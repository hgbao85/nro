// E2E camera + parallax (P1-40; NT1-18; QA WLD-06, 07, HUD-05): ở 1366×768, 1920×1080, 740×360 và khi đổi cỡ
// 1366×768 → 740×360, khung nhìn camera luôn nằm trong map (đứng sát mép trái bằng cách giữ A), zoom đúng công thức
// MASTER_SPEC 5.3 với sàn phủ kín của A-219, lớp parallax xa phủ kín khung nhìn, lớp gần không hở đáy. HUD ở
// 1280×720 (hợp của `hud-top-left`, `hud-top-right` và khung chat thu gọn kèm số tin mới, đo khi không còn dòng xem
// nhanh; C8.5, A-309) chiếm ≤ 15 % diện tích. Ảnh chụp được đính kèm. Chạy trên cả ba trình duyệt.
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { enterWorld, readDebug, selfOf, waitForDebug, type DwDebugSnapshot } from './support/game';
import { attachJson } from './support/machine-load';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';

const EPS = 0.01;
const HUD_AREA_MAX = 0.15;
const DPR_MAX = 2; // game/game-constants.ts
const VIEW_BASE_H = 640; // game/systems/camera-system.ts (MASTER_SPEC 5.3)

test.use({ viewport: { width: 1366, height: 768 } });

interface HostSize {
  w: number;
  h: number;
  dpr: number;
}

function hostSize(page: Page): Promise<HostSize> {
  return page.evaluate((dprMax) => {
    const host = document.querySelector('[data-testid="game-host"]');
    const rect = host?.getBoundingClientRect();
    return { w: rect?.width ?? 0, h: rect?.height ?? 0, dpr: Math.min(window.devicePixelRatio || 1, dprMax) };
  }, DPR_MAX);
}

/** A-219: max(clamp(cssH / 640, 1, 3), cssW / mapW, cssH / mapH) × DPR. */
function expectedZoom(size: HostSize, mapW: number, mapH: number): number {
  const base = Math.min(Math.max(size.h / VIEW_BASE_H, 1), 3);
  return Math.max(base, size.w / mapW, size.h / mapH) * size.dpr;
}

async function checkView(page: Page, testInfo: TestInfo, label: string): Promise<void> {
  // Đổi cỡ được gộp theo requestAnimationFrame: chờ camera dùng đúng cỡ mới của game-host.
  const size = await hostSize(page);
  const frame: DwDebugSnapshot = await waitForDebug(
    page,
    (d) => {
      const z = expectedZoom(size, d.camera.mapW, d.camera.mapH);
      const viewW = size.w / (z / size.dpr);
      return d.camera.mapW > 0 && Math.abs(d.camera.zoom - z) < 1e-6 && Math.abs(d.camera.viewW - viewW) < EPS;
    },
    `camera theo cỡ ${label} (${size.w}×${size.h})`,
    WAIT.stateMs,
  );
  const { camera, parallax } = frame;
  const zoom = expectedZoom(size, camera.mapW, camera.mapH);
  const cssZoom = zoom / size.dpr;
  const measured = { label, size, camera, parallax, expectedZoom: zoom, self: selfOf(frame).predicted };
  await attachJson(testInfo, `camera-${label}`, measured);
  await testInfo.attach(`screen-${label}`, { body: await page.screenshot(), contentType: 'image/png' });

  expect(camera.zoom, label).toBeCloseTo(zoom, 6);
  expect(camera.viewW, label).toBeCloseTo(size.w / cssZoom, 2);
  expect(camera.viewH, label).toBeCloseTo(size.h / cssZoom, 2);
  // Khung nhìn trong map, không lộ vùng ngoài map (NT1-18).
  expect(camera.scrollX, label).toBeGreaterThanOrEqual(-EPS);
  expect(camera.scrollY, label).toBeGreaterThanOrEqual(-EPS);
  expect(camera.scrollX + camera.viewW, label).toBeLessThanOrEqual(camera.mapW + EPS);
  expect(camera.scrollY + camera.viewH, label).toBeLessThanOrEqual(camera.mapH + EPS);
  // Đang đứng sát mép trái map → camera kẹp ở mép trái.
  expect(camera.scrollX, label).toBeCloseTo(0, 6);
  // Parallax: lớp xa phủ [skyFillH, viewH) và dải trời phủ [0, skyFillH); lớp gần không hở đáy (A-220).
  expect(parallax.skyFillH, label).toBeGreaterThanOrEqual(0);
  expect(parallax.far.x, label).toBeLessThanOrEqual(EPS);
  expect(parallax.far.y, label).toBeCloseTo(parallax.skyFillH, 6);
  expect(parallax.far.w, label).toBeGreaterThanOrEqual(camera.viewW - EPS);
  expect(parallax.far.y + parallax.far.h, label).toBeGreaterThanOrEqual(camera.viewH - EPS);
  expect(parallax.near.x, label).toBeLessThanOrEqual(EPS);
  expect(parallax.near.w, label).toBeGreaterThanOrEqual(camera.viewW - EPS);
  expect(parallax.near.y + parallax.near.h, label).toBeGreaterThanOrEqual(camera.viewH - EPS);
}

async function resize(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  // WebKit trả về trước khi trang nhận cỡ mới (đọc ngay vẫn ra cỡ cũ): chờ `game-host` (phủ kín màn) đúng cỡ rồi mới
  // đo, nếu không `checkView` chờ camera khớp cỡ cũ trong khi camera đã theo cỡ mới.
  await expect
    .poll(
      async () => {
        const size = await hostSize(page);
        return `${size.w}x${size.h}`;
      },
      { timeout: WAIT.stateMs },
    )
    .toBe(`${width}x${height}`);
}

interface NamedBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Diện tích hợp của các hình chữ nhật (nén toạ độ; số hình nhỏ nên duyệt ô là đủ). */
function unionArea(boxes: readonly NamedBox[]): number {
  const xs = [...new Set(boxes.flatMap((b) => [b.x, b.x + b.width]))].sort((p, q) => p - q);
  const ys = [...new Set(boxes.flatMap((b) => [b.y, b.y + b.height]))].sort((p, q) => p - q);
  let area = 0;
  for (let i = 1; i < xs.length; i += 1) {
    for (let j = 1; j < ys.length; j += 1) {
      const x0 = xs[i - 1] ?? 0;
      const x1 = xs[i] ?? 0;
      const y0 = ys[j - 1] ?? 0;
      const y1 = ys[j] ?? 0;
      const covered = boxes.some((b) => b.x <= x0 && x1 <= b.x + b.width && b.y <= y0 && y1 <= b.y + b.height);
      if (covered) area += (x1 - x0) * (y1 - y0);
    }
  }
  return area;
}

/** HUD (NT1-18) = hợp của hai dải trên và khung chat thu gọn, đo khi không còn dòng xem nhanh (C8.5). */
async function hudAreaRatio(page: Page): Promise<{ ratio: number; boxes: NamedBox[] }> {
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'false');
  // Dòng kênh bản đồ của spec khác cùng khu tự hết hạn xem nhanh sau CHAT_PEEK_MS (8 s).
  await expect(page.getByTestId(TID.chatPeekLine)).toHaveCount(0, { timeout: WAIT.travelMs });
  const boxes: NamedBox[] = [];
  for (const id of [TID.hudTopLeft, TID.hudTopRight, TID.chat]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box, `${id} phải hiển thị`).not.toBeNull();
    if (box === null) continue;
    boxes.push({ id, ...box });
  }
  const viewport = page.viewportSize();
  const total = (viewport?.width ?? 1) * (viewport?.height ?? 1);
  return { ratio: unionArea(boxes) / total, boxes };
}

test('camera trong map và parallax phủ kín ở 1366×768, 1920×1080, 740×360, sau khi đổi cỡ; HUD ≤ 15 % ở 1280×720', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(300_000);
  await enterWorld(page, request, { namePrefix: 'Cam' }); // spawn mặc định dawn_village (400, 512)

  // Giữ A tới khi chạm mép trái (kẹp ở x = PLAYER_HITBOX_W / 2); máy bận thì đi chậm hơn nên chờ theo vị trí.
  await page.keyboard.down('KeyA');
  try {
    await expect
      .poll(async () => selfOf(await readDebug(page)).predicted.x, { timeout: WAIT.travelMs })
      .toBeLessThan(11);
  } finally {
    await page.keyboard.up('KeyA');
  }

  await checkView(page, testInfo, '1366x768');
  await resize(page, 1920, 1080);
  await checkView(page, testInfo, '1920x1080');
  await resize(page, 740, 360);
  await checkView(page, testInfo, '740x360');
  await resize(page, 1366, 768);
  await checkView(page, testInfo, '1366x768-again');
  await resize(page, 740, 360); // NT1-18: "kể cả sau resize"
  await checkView(page, testInfo, 'resize-1366x768-to-740x360');

  await resize(page, 1280, 720);
  await checkView(page, testInfo, '1280x720');
  const hud = await hudAreaRatio(page);
  await attachJson(testInfo, 'hud-area-1280x720', {
    ...hud,
    limit: HUD_AREA_MAX,
    note: 'Hợp của hud-top-left, hud-top-right và chat thu gọn (C8.5)',
  });
  expect(hud.ratio).toBeLessThanOrEqual(HUD_AREA_MAX);
});

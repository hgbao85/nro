// E2E điều khiển bàn phím (P1-47, NT1-35 phần M3; QA CTL-01..03, 05). Phần cần chat/cài đặt (Enter, O, đứng yên khi
// gõ chat) thuộc M4 (SD-4). Tốc độ đo từ snapshot của server theo từng tick (support/motion.ts: cặp snapshot cách 1
// tick, Δx đúng bằng số bước nguyên; không phụ thuộc FPS, độ trễ hay input tới thành đợt khi máy quá tải),
// đỉnh nhảy đo từ `__DW_DEBUG__.self.recentStepY` (y dự đoán sau mỗi bước 50 ms, A-229) và đối chiếu snapshot.
// Nhân vật đặt ở đầu trái `dawn_village` (vùng chung của các spec không đếm người chơi khác).
import { expect, test } from '@playwright/test';
import { disconnectPlacementClient } from './support/db';
import {
  enterWorld,
  holdKey,
  holdKeys,
  readDebug,
  recordSocketFrames,
  selfOf,
  trackMinStepY,
  type DwDebugSnapshot,
} from './support/game';
import { attachJson, startLoadProbe } from './support/machine-load';
import { expectedJumpApex, isGrounded, MAX_STEP_DX_ERROR_PX, measureGroundSpeed, selfSamples } from './support/motion';
import { sharedGame } from './support/shared';
import { TID } from './support/test-ids';

const { RUN_SPEED, WALK_SPEED } = sharedGame;

const SPEED_TOLERANCE = 0.02;
const APEX_TOLERANCE_PX = 2;
/** Mỗi bước đếm được là một phép đo chính xác (Δx đúng n × 11 px hoặc n × 5,5 px), nên 20 bước (1 s) là đủ. */
const MIN_SERVER_STEPS = 20;
const STOP_AFTER_BLUR_MAX_MS = 200; // NT1-35, CTL-02

test.skip(({ browserName }) => browserName !== 'chromium', 'Spec nặng chỉ chạy trên Chromium (T4)');
test.afterAll(disconnectPlacementClient);

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

interface BlurSample {
  t: number;
  x: number;
  serverX: number;
  corrections: number;
}

/** Mốc cuối (ms sau blur) mà x dự đoán đổi do bước cục bộ, mốc cuối do server sửa, mốc cuối x server đổi. */
function analyzeBlurTrace(trace: readonly BlurSample[]): {
  localStopMs: number;
  correctionMs: number[];
  serverStopMs: number;
} {
  let localStopMs = 0;
  let serverStopMs = 0;
  const correctionMs: number[] = [];
  for (let i = 1; i < trace.length; i += 1) {
    const cur = trace[i];
    const prev = trace[i - 1];
    if (cur === undefined || prev === undefined) continue;
    if (Math.abs(cur.serverX - prev.serverX) > 0.01) serverStopMs = cur.t;
    if (Math.abs(cur.x - prev.x) <= 0.01) continue;
    if (cur.corrections !== prev.corrections) correctionMs.push(cur.t);
    else localStopMs = cur.t;
  }
  return { localStopMs, correctionMs, serverStopMs };
}

test('chạy 220 px/s, Shift đi bộ 110 px/s (theo từng tick server), đỉnh nhảy 106,75 px (CTL-01)', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const frames = recordSocketFrames(page);
  await enterWorld(page, request, { place: { mapId: 'dawn_village', x: 200, y: 512 }, namePrefix: 'Ctl' });

  let from = frames.frames.length;
  await holdKey(page, 'KeyD', 3_200);
  const run = measureGroundSpeed(selfSamples(frames, from), RUN_SPEED);
  from = frames.frames.length;
  await holdKeys(page, ['ShiftLeft', 'KeyA'], 3_200);
  const walk = measureGroundSpeed(selfSamples(frames, from), -WALK_SPEED);
  await attachJson(testInfo, 'speeds', { run, walk });
  expect(run, 'không có đoạn chạy liên tục trong snapshot').not.toBeNull();
  expect(walk, 'không có đoạn đi bộ liên tục trong snapshot').not.toBeNull();
  if (run === null || walk === null) return;
  expect(run.steps).toBeGreaterThanOrEqual(MIN_SERVER_STEPS);
  expect(walk.steps).toBeGreaterThanOrEqual(MIN_SERVER_STEPS);
  expect(run.irregular).toBe(0);
  expect(walk.irregular).toBe(0);
  expect(run.maxStepError).toBeLessThanOrEqual(MAX_STEP_DX_ERROR_PX);
  expect(walk.maxStepError).toBeLessThanOrEqual(MAX_STEP_DX_ERROR_PX);
  expect(Math.abs(run.speed - RUN_SPEED)).toBeLessThanOrEqual(RUN_SPEED * SPEED_TOLERANCE);
  expect(Math.abs(Math.abs(walk.speed) - WALK_SPEED)).toBeLessThanOrEqual(WALK_SPEED * SPEED_TOLERANCE);

  // Nhảy tại chỗ: đứng yên trên đất rồi chạm Space (chốt "đã nhấn", A-230).
  await expect
    .poll(async () => {
      const self = selfOf(await readDebug(page));
      const settled =
        Math.abs(self.predicted.x - self.server.x) < 0.01 && Math.abs(self.predicted.y - self.server.y) < 0.01;
      return isGrounded(self) && settled;
    })
    .toBe(true);
  const y0 = selfOf(await readDebug(page)).predicted.y;
  from = frames.frames.length;
  const tracker = await trackMinStepY(page);
  await holdKey(page, 'Space', 80);
  await page.waitForTimeout(1_300);
  const steps = selfOf(await readDebug(page)).recentStepY;
  const apex = y0 - (await tracker.stop());
  const snapshotYs = selfSamples(frames, from).map((s) => s.y);
  const snapshotApex = y0 - Math.min(...snapshotYs);
  const expected = expectedJumpApex();
  await attachJson(testInfo, 'jump', { y0, apex, snapshotApex, expected, recentStepY: steps });
  expect(Math.abs(apex - expected)).toBeLessThanOrEqual(APEX_TOLERANCE_PX);
  expect(snapshotApex).toBeGreaterThanOrEqual(expected - 3);
});

test('Space/mũi tên không cuộn trang; mất focus khi giữ D → dừng ≤ 200 ms; cửa sổ mở thì khoá phím (CTL-02, 03, 05)', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  await enterWorld(page, request, { place: { mapId: 'dawn_village', x: 300, y: 512 }, namePrefix: 'Key' });

  // CTL-03: Space và 4 mũi tên bị preventDefault (listener của test chạy sau listener của client), trang không cuộn.
  await page.evaluate(() => {
    const w = window as Window & { __e2eKeys?: { code: string; prevented: boolean }[] };
    w.__e2eKeys = [];
    window.addEventListener('keydown', (e) => w.__e2eKeys?.push({ code: e.code, prevented: e.defaultPrevented }));
  });
  const scroll = () => page.evaluate(() => [window.scrollX, window.scrollY, document.scrollingElement?.scrollTop ?? 0]);
  const scrollBefore = await scroll();
  const codes = ['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
  for (const code of codes) await page.keyboard.press(code);
  const keys = await page.evaluate(
    () => (window as Window & { __e2eKeys?: { code: string; prevented: boolean }[] }).__e2eKeys ?? [],
  );
  expect(keys).toEqual(codes.map((code) => ({ code, prevented: true })));
  expect(await scroll()).toEqual(scrollBefore);

  // Trái + phải cùng lúc → đứng yên (MASTER_SPEC Phần 18); đo khi cả hai phím đã được giữ.
  await page.waitForTimeout(800); // chờ cú nhảy ở trên tiếp đất
  await page.keyboard.down('KeyA');
  await page.keyboard.down('KeyD');
  try {
    await page.waitForTimeout(150);
    const xBoth = selfOf(await readDebug(page)).predicted.x;
    await page.waitForTimeout(500);
    expect(selfOf(await readDebug(page)).predicted.x).toBeCloseTo(xBoth, 1);
  } finally {
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyA');
  }

  // CTL-02: giữ D rồi cửa sổ mất focus (`blur`) → client nhả mọi phím; đo trong trang theo từng frame. Bước dự đoán
  // cục bộ phải dừng ≤ 200 ms; thay đổi do server sửa vị trí (`self.corrections` tăng, ví dụ server tụt sau vì máy
  // quá tải) không phải nhân vật còn chạy theo phím nên được tách riêng trong file đính kèm.
  const xBeforeHold = selfOf(await readDebug(page)).predicted.x;
  await page.keyboard.down('KeyD');
  let trace: BlurSample[] = [];
  const probe = startLoadProbe();
  try {
    // Điều kiện trước: nhân vật đang thật sự chạy sang phải khi mất focus (không thì phép đo vô nghĩa).
    await expect
      .poll(async () => selfOf(await readDebug(page)).predicted.x, { timeout: 5_000 })
      .toBeGreaterThan(xBeforeHold + 40);
    trace = await page.evaluate(async () => {
      const read = () => (window as DebugWindow).__DW_DEBUG__?.self ?? null;
      const t0 = performance.now();
      window.dispatchEvent(new Event('blur'));
      const out: BlurSample[] = [];
      while (performance.now() - t0 < 900) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const self = read();
        out.push({
          t: performance.now() - t0,
          x: self?.predicted.x ?? Number.NaN,
          serverX: self?.server.x ?? Number.NaN,
          corrections: self?.corrections ?? 0,
        });
      }
      return out;
    });
  } finally {
    await page.keyboard.up('KeyD');
  }
  const load = probe.stop();
  const stop = analyzeBlurTrace(trace);
  await attachJson(testInfo, 'blur-stop', { ...stop, load, trace });
  expect(trace.length).toBeGreaterThan(5);
  expect(stop.localStopMs, load.note).toBeLessThanOrEqual(STOP_AFTER_BLUR_MAX_MS);

  // CTL-05: cửa sổ Thông tin đang mở thì D không di chuyển (A-224); đóng bằng Esc thì di chuyển lại ngay.
  const info = page.getByTestId(TID.characterInfoWindow);
  await page.keyboard.press('KeyC');
  await expect(info).toBeVisible();
  const xOpen = selfOf(await readDebug(page)).predicted.x;
  await holdKey(page, 'KeyD', 600);
  await page.waitForTimeout(150);
  expect(Math.abs(selfOf(await readDebug(page)).predicted.x - xOpen)).toBeLessThan(0.5);
  await page.keyboard.press('Escape');
  await expect(info).toHaveCount(0);
  await page.keyboard.down('KeyD');
  try {
    await expect
      .poll(async () => selfOf(await readDebug(page)).predicted.x, { timeout: 3_000 })
      .toBeGreaterThan(xOpen + 50);
  } finally {
    await page.keyboard.up('KeyD');
  }
});

// E2E thao tác cảm ứng cần kéo và đa chạm (P1-48; NT1-36; QA MOB-02, 03, 04, 05; A-227, A-228, A-309), 740×360
// `pointer: coarse`. Chỉ chạy trên Chromium (A-350): Playwright chỉ có `touchscreen.tap` một điểm cho Firefox/WebKit,
// còn kéo joystick, giữ hai ngón và kéo hai ngón cần `Input.dispatchTouchEvent` của Chrome DevTools Protocol
// (support/touch.ts). Bố cục cảm ứng, menu, chặn cử chỉ, chạm nút chat chạy trên cả ba trình duyệt ở
// mobile-landscape.spec.ts. Vị trí server đọc từ snapshot sau khi server đã cho thấy thao tác xong (frame Playwright có
// thể tới trễ khi máy bận, QA-P1-12); các khoảng giữ ngón là thời lượng thao tác, không phải chờ đồng bộ.
import type { Page } from '@playwright/test';
import { boxOf, center, pointOutside, type Box } from './support/boxes';
import { expect, test } from './support/fixtures';
import { enterWorld, readDebug, recordSocketFrames, selfOf, waitStanding } from './support/game';
import { attachJson } from './support/machine-load';
import { MAX_STEP_DX_ERROR_PX, measureGroundSpeed, selfSamples, waitServerStopped } from './support/motion';
import { observeSelfX } from './support/page-watch';
import { sharedGame } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { CdpTouch } from './support/touch';

const { WALK_SPEED } = sharedGame;
const LANDSCAPE = { width: 740, height: 360 };
const PORTRAIT = { width: 375, height: 812 };
const JOYSTICK_RADIUS_PX = 56; // input/joystick.ts (A-227)

test.skip(
  ({ browserName: engine }) => engine !== 'chromium',
  'Kéo/đa chạm cần CDP Input.dispatchTouchEvent, chỉ Chromium có (A-350)',
);
test.use({ hasTouch: true, isMobile: true, viewport: LANDSCAPE });

const serverX = async (page: Page): Promise<number> => selfOf(await readDebug(page)).server.x;

test('kéo 2 ngón bị chặn; đa chạm: vừa chạy vừa nhảy; nghiêng 30 % đi bộ ≈ 110 px/s; màn dọc khoá điều khiển, xoay lại không tải lại (MOB-02..05)', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(300_000);
  const frames = recordSocketFrames(page);
  await enterWorld(page, request, { namePrefix: 'Tch' });

  // MOB-04: kéo 2 ngón → touchmove nhiều điểm đều bị preventDefault, trang không cuộn/zoom.
  await page.evaluate(() => {
    const w = window as Window & { __e2eTouchMoves?: { touches: number; prevented: boolean }[] };
    w.__e2eTouchMoves = [];
    window.addEventListener(
      'touchmove',
      (e) => w.__e2eTouchMoves?.push({ touches: e.touches.length, prevented: e.defaultPrevented }),
      { passive: true },
    );
  });
  const touch = await CdpTouch.open(page);
  try {
    const a = { id: 11, x: 430, y: 160 };
    const b = { id: 12, x: 520, y: 160 };
    await touch.start([a, b]);
    await touch.move([
      { ...a, x: a.x + 30 },
      { ...b, x: b.x + 30, y: b.y + 20 },
    ]);
    await touch.move([
      { ...a, x: a.x + 60 },
      { ...b, x: b.x + 60, y: b.y + 40 },
    ]);
    await touch.end();
    const moves = await page.evaluate(
      () => (window as Window & { __e2eTouchMoves?: { touches: number; prevented: boolean }[] }).__e2eTouchMoves ?? [],
    );
    const multi = moves.filter((m) => m.touches >= 2);
    expect(multi.length).toBeGreaterThan(0);
    expect(multi.every((m) => m.prevented)).toBe(true);
    expect(await page.evaluate(() => [window.scrollX, window.scrollY, window.visualViewport?.scale ?? 1])).toEqual([
      0, 0, 1,
    ]);

    // MOB-03: ngón 1 kéo joystick sang phải 80 % (chạy), ngón 2 chạm btn-jump cùng lúc.
    const zone = await boxOf(page.getByTestId(TID.joystick), 'joystick');
    const jump = center(await boxOf(page.getByTestId(TID.btnJump), 'btn-jump'));
    const origin = { id: 1, x: zone.x + 120, y: zone.y + zone.height - 80 };
    const start = (await waitStanding(page)).server;
    let from = frames.frames.length;
    await touch.start([origin]);
    await expect(page.getByTestId(TID.joystickBase)).toBeVisible();
    await expect(page.getByTestId(TID.joystickKnob)).toBeVisible();
    const held = await touch.drag(origin, { x: origin.x + 0.8 * JOYSTICK_RADIUS_PX, y: origin.y });
    await page.waitForTimeout(300); // thời lượng thao tác: đang chạy
    await touch.start([held, { id: 2, ...jump }]);
    await page.waitForTimeout(120); // ngón 2 chạm nhảy
    await touch.move([held]); // nhả ngón 2, ngón 1 vẫn giữ
    await page.waitForTimeout(900); // tiếp tục chạy
    await touch.end();
    await expect(page.getByTestId(TID.joystickBase)).toHaveCount(0);
    let run = selfSamples(frames, from);
    await expect
      .poll(
        () => {
          run = selfSamples(frames, from);
          const maxX = Math.max(...run.map((s) => s.x));
          const minY = Math.min(...run.map((s) => s.y));
          return maxX - start.x > 150 && start.y - minY > 60;
        },
        { timeout: WAIT.travelMs, message: 'snapshot server: đã chạy sang phải > 150 px và nhảy > 60 px' },
      )
      .toBe(true);
    await attachJson(testInfo, 'run-and-jump', {
      start,
      maxX: Math.max(...run.map((s) => s.x)),
      minY: Math.min(...run.map((s) => s.y)),
      samples: run.length,
    });

    // MOB-02, A-227: nghiêng 30 % (< 50 %) → đi bộ; tốc độ theo từng tick server (support/motion.ts).
    await waitStanding(page);
    from = frames.frames.length;
    await touch.start([origin]);
    await touch.drag(origin, { x: origin.x + 0.3 * JOYSTICK_RADIUS_PX, y: origin.y });
    await page.waitForTimeout(2_400); // thời lượng thao tác: đi bộ
    await touch.end();
    const walk = measureGroundSpeed(await waitServerStopped(frames, from, WALK_SPEED, WAIT.travelMs), WALK_SPEED);
    await attachJson(testInfo, 'walk-30pct', walk);
    expect(walk, 'không có đoạn đi bộ trong snapshot').not.toBeNull();
    expect(walk?.steps ?? 0).toBeGreaterThanOrEqual(15); // mỗi bước là một phép đo chính xác (support/motion.ts)
    expect(walk?.irregular ?? 1).toBe(0);
    expect(walk?.maxStepError ?? 1).toBeLessThanOrEqual(MAX_STEP_DX_ERROR_PX);
    expect(Math.abs((walk?.speed ?? 0) - WALK_SPEED)).toBeLessThanOrEqual(WALK_SPEED * 0.02);

    // MOB-05, A-228: màn dọc → lớp phủ xoay máy, điều khiển bị khoá; xoay lại không tải lại trang.
    await page.evaluate(() => {
      (window as Window & { __e2eRotateMarker?: string }).__e2eRotateMarker = 'kept';
    });
    await page.setViewportSize(PORTRAIT);
    await expect(page.getByTestId(TID.rotateDeviceOverlay)).toBeVisible();
    const frozenX = (await waitStanding(page)).server.x;
    const p = { id: 3, x: 90, y: PORTRAIT.height - 200 };
    await touch.start([p]);
    await touch.drag(p, { x: p.x + 0.8 * JOYSTICK_RADIUS_PX, y: p.y });
    const locked = await observeSelfX(page, 'server', 700, 10); // ngón vẫn giữ trong cửa sổ quan sát
    await touch.end();
    expect(Math.max(Math.abs(locked.max - frozenX), Math.abs(locked.min - frozenX))).toBeLessThan(0.05);
    await page.setViewportSize(LANDSCAPE);
    await expect(page.getByTestId(TID.rotateDeviceOverlay)).toBeHidden();
    expect(await page.evaluate(() => (window as Window & { __e2eRotateMarker?: string }).__e2eRotateMarker)).toBe(
      'kept',
    );
    // Điều khiển hoạt động lại sau khi xoay ngang.
    const back = await boxOf(page.getByTestId(TID.joystick), 'joystick');
    const q = { id: 4, x: back.x + 120, y: back.y + back.height - 80 };
    const x0 = await serverX(page);
    await touch.start([q]);
    await touch.drag(q, { x: q.x + 0.8 * JOYSTICK_RADIUS_PX, y: q.y });
    await expect.poll(() => serverX(page), { timeout: WAIT.stateMs }).toBeGreaterThan(x0 + 30);
    await touch.end();
  } finally {
    await touch.detach();
  }
});

test('kéo joystick khi đang gõ chat → mọi move:input gửi đi có buttons 0, nhân vật đứng yên (A-309, NT1-35)', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  const frames = recordSocketFrames(page);
  await enterWorld(page, request, { namePrefix: 'Mcd' });
  await page.getByTestId(TID.chatToggle).tap();
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'true');
  const input = page.getByTestId(TID.chatInput);
  await expect(input).toBeFocused();

  // Đang gõ: kéo joystick (điểm chạm ngoài khung chat) → mọi move:input gửi trong lúc đó có buttons = 0.
  const zone = await boxOf(page.getByTestId(TID.joystick), 'joystick');
  const avoid: Box[] = [];
  for (const id of [TID.chatLog, TID.chatInput, TID.chatSend, TID.chatCounter, TID.chatNotice, TID.chatToggle]) {
    const el = page.getByTestId(id);
    if ((await el.count()) > 0) avoid.push(await boxOf(el, id));
  }
  const p = { id: 7, ...pointOutside(zone, avoid) };
  const x0 = (await waitStanding(page)).server.x;
  const from = frames.frames.length;
  const touch = await CdpTouch.open(page);
  try {
    await touch.start([p]);
    await touch.drag(p, { x: p.x + 0.8 * JOYSTICK_RADIUS_PX, y: p.y });
    // Ngón giữ tới khi server đã nhận vài input của lúc kéo (đếm frame, không theo đồng hồ).
    await expect
      .poll(() => frames.sent('move:input').filter((f) => f.index >= from).length, { timeout: WAIT.stateMs })
      .toBeGreaterThanOrEqual(5);
    await touch.end();
  } finally {
    await touch.detach();
  }
  const inputs = frames.sent('move:input').filter((f) => f.index >= from);
  const buttons = inputs.map((f) => (Array.isArray(f.args[0]) ? Number(f.args[0][1]) : Number.NaN));
  await attachJson(testInfo, 'drag-while-typing', {
    point: p,
    avoid,
    buttons,
    focused: await input.evaluate((el) => el === document.activeElement),
  });
  expect(buttons.every((b) => b === 0)).toBe(true);
  expect(Math.abs((await serverX(page)) - x0)).toBeLessThanOrEqual(0.5);
});

// E2E thao tác cảm ứng cần kéo và đa chạm (P1-48; NT1-35, NT1-36; QA MOB-02, 03, 04, 05; QA-P1-15; A-227, A-228,
// A-309), 740×360 `pointer: coarse`. Chỉ chạy trên Chromium (A-350): Playwright chỉ có `touchscreen.tap` một điểm
// cho Firefox/WebKit, còn kéo joystick, giữ hai ngón và kéo hai ngón cần `Input.dispatchTouchEvent` của Chrome DevTools
// Protocol (support/touch.ts). Bố cục cảm ứng, menu, chặn cử chỉ, chạm nút chat chạy trên cả ba trình duyệt ở
// mobile-landscape.spec.ts. Vị trí server đọc từ snapshot sau khi server đã cho thấy thao tác xong (frame Playwright có
// thể tới trễ khi máy bận, QA-P1-12); các khoảng giữ ngón là thời lượng thao tác, không phải chờ đồng bộ. Chat cảm ứng
// (QA-P1-15): gửi xong ô chat giữ focus và mọi input là 0; chạm joystick kết thúc gõ và điều khiển ngay trong lần chạm.
import type { Page } from '@playwright/test';
import { boxOf, center, pointOutside, type Box } from './support/boxes';
import { expect, test } from './support/fixtures';
import {
  enterWorld,
  installPageSocketOrder,
  readDebug,
  readPageSocketOrder,
  recordSocketFrames,
  selfOf,
  waitStanding,
  type SocketFrame,
} from './support/game';
import { attachJson } from './support/machine-load';
import { MAX_STEP_DX_ERROR_PX, measureGroundSpeed, selfSamples, waitServerStopped } from './support/motion';
import { observeSelfX } from './support/page-watch';
import { sharedGame } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { CdpTouch } from './support/touch';

const { Buttons, WALK_SPEED } = sharedGame;
const LANDSCAPE = { width: 740, height: 360 };
const PORTRAIT = { width: 375, height: 812 };
const JOYSTICK_RADIUS_PX = 56; // input/joystick.ts (A-227)
const TYPING_FRAMES_MIN = 10; // số move:input tối thiểu gửi trong lúc gõ (0,5 s ở 20 Hz) để phép kiểm NT1-35 có nghĩa
const MOVED_MIN_PX = 16; // nhân vật đã thật sự chạy (server) trong lần chạm

test.skip(
  ({ browserName: engine }) => engine !== 'chromium',
  'Kéo/đa chạm cần CDP Input.dispatchTouchEvent, chỉ Chromium có (A-350)',
);
test.use({ hasTouch: true, isMobile: true, viewport: LANDSCAPE });

const serverX = async (page: Page): Promise<number> => selfOf(await readDebug(page)).server.x;

/** `move:input` trang gửi từ mốc `t` (đồng hồ trang, support/page-socket-log.ts): mốc và `buttons`. */
function movesSince(frames: readonly SocketFrame[], t: number): { t: number; buttons: number }[] {
  return frames
    .filter((f) => f.dir === 'sent' && f.event === 'move:input' && f.at >= t)
    .map((f) => ({ t: f.at, buttons: Array.isArray(f.args[0]) ? Number(f.args[0][1]) : Number.NaN }));
}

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

test('gửi chat cảm ứng: ô chat giữ focus, input 0; kéo joystick → hết gõ, chạy ngay trong cùng lần chạm (QA-P1-15, NT1-35)', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(240_000);
  await installPageSocketOrder(page);
  await enterWorld(page, request, { namePrefix: 'Mcd' });
  const chat = page.getByTestId(TID.chat);
  const input = page.getByTestId(TID.chatInput);
  await page.getByTestId(TID.chatToggle).tap();
  await expect(chat).toHaveAttribute('data-expanded', 'true');
  await expect(input).toBeFocused();
  const text = `cgu ${Date.now() % 100_000}`;
  await input.fill(text);
  await page.getByTestId(TID.chatSend).tap();
  await expect(page.getByTestId(TID.chatLineText).filter({ hasText: text })).toHaveCount(1);
  await expect(input).toBeFocused(); // A-309: gửi xong giữ bàn phím ảo để gửi tiếp
  await expect(input).toHaveValue('');

  // NT1-35: đang gõ thì mọi move:input có buttons 0, kể cả khi giữ phím di chuyển. Mốc mất focus ghi trong trang.
  const typingFrom = await page.evaluate(() => {
    const w = window as Window & { __e2eChatBlurAt?: number | null };
    w.__e2eChatBlurAt = null;
    const el = document.querySelector('[data-testid="chat-input"]');
    el?.addEventListener('blur', () => (w.__e2eChatBlurAt ??= performance.now()), { once: true });
    return performance.now();
  });
  await page.keyboard.down('ArrowRight');
  await expect
    .poll(async () => movesSince(await readPageSocketOrder(page), typingFrom).length, { timeout: WAIT.stateMs })
    .toBeGreaterThanOrEqual(TYPING_FRAMES_MIN);
  await page.keyboard.up('ArrowRight');
  await expect(input).toBeFocused();

  // Chạm joystick (điểm ngoài khung chat): ô chat mất focus ngay lúc chạm, chính lần chạm đó kéo nhân vật chạy.
  const zone = await boxOf(page.getByTestId(TID.joystick), 'joystick');
  const avoid: Box[] = [];
  for (const id of [TID.chatLog, TID.chatInput, TID.chatSend, TID.chatCounter, TID.chatNotice, TID.chatToggle]) {
    const el = page.getByTestId(id);
    if ((await el.count()) > 0) avoid.push(await boxOf(el, id));
  }
  const p = { id: 7, ...pointOutside(zone, avoid) };
  const x0 = (await waitStanding(page)).server.x;
  const touch = await CdpTouch.open(page);
  let heldUntil = Number.NaN;
  let x1 = x0;
  try {
    await touch.start([p]);
    await expect(input).not.toBeFocused();
    await touch.drag(p, { x: p.x + 0.8 * JOYSTICK_RADIUS_PX, y: p.y });
    await expect
      .poll(async () => (x1 = await serverX(page)), { timeout: WAIT.stateMs })
      .toBeGreaterThanOrEqual(x0 + MOVED_MIN_PX);
    heldUntil = await page.evaluate(() => performance.now());
    await touch.end();
  } finally {
    await touch.detach();
  }
  const blurAt = await page.evaluate(() => (window as Window & { __e2eChatBlurAt?: number | null }).__e2eChatBlurAt);
  const moves = movesSince(await readPageSocketOrder(page), typingFrom);
  const whileTyping = moves.filter((m) => blurAt === null || blurAt === undefined || m.t < blurAt);
  const inTouch = moves.filter((m) => typeof blurAt === 'number' && m.t >= blurAt && m.t <= heldUntil);
  await attachJson(testInfo, 'drag-after-send', { point: p, avoid, typingFrom, blurAt, heldUntil, x0, x1, moves });
  expect(typeof blurAt, 'ô chat mất focus khi chạm joystick').toBe('number');
  expect(whileTyping.length).toBeGreaterThanOrEqual(TYPING_FRAMES_MIN);
  expect(
    whileTyping.filter((m) => m.buttons !== 0),
    'đang gõ: mọi move:input có buttons 0',
  ).toEqual([]);
  expect(
    inTouch.some((m) => (m.buttons & Buttons.RIGHT) !== 0),
    'cùng lần chạm: move:input mang bit RIGHT',
  ).toBe(true);
  expect(x1 - x0).toBeGreaterThanOrEqual(MOVED_MIN_PX);
  await expect(chat).toHaveAttribute('data-expanded', 'true'); // khung chat vẫn mở, chỉ hết gõ
});

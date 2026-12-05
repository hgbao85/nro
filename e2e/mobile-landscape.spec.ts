// E2E điều khiển cảm ứng màn ngang (P1-48; NT1-36; QA MOB-01..05, 08, 11). Thiết bị `pointer: coarse` giả lập
// (hasTouch + isMobile, 740×360): joystick động nửa trái, `btn-jump`, `btn-menu` mở `touch-menu`; mọi nút ≥ 48×48 CSS
// px, không chồng dải HUD trên (A-226); đa chạm qua CDP (vừa chạy vừa nhảy), nghiêng < 50 % đi bộ (A-227); trình
// duyệt không chiếm thao tác (touch-action, overscroll, user-select, menu ngữ cảnh, kéo 2 ngón); màn dọc hiện
// `rotate-device-overlay` và khoá điều khiển, xoay lại không tải lại trang (A-228); nút toàn màn hình chỉ khi
// `document.fullscreenEnabled`. Desktop dùng chuột không có phần tử cảm ứng nào.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { enterWorld, readDebug, recordSocketFrames, selfOf } from './support/game';
import { attachJson } from './support/machine-load';
import { MAX_STEP_DX_ERROR_PX, measureGroundSpeed, selfSamples } from './support/motion';
import { sharedGame } from './support/shared';
import { TID } from './support/test-ids';
import { CdpTouch } from './support/touch';

const { WALK_SPEED } = sharedGame;
const LANDSCAPE = { width: 740, height: 360 };
const PORTRAIT = { width: 375, height: 812 };
const MIN_TOUCH_PX = 48;
const JOYSTICK_RADIUS_PX = 56; // input/joystick.ts (A-227)
const TOUCH_ELEMENTS = [TID.joystick, TID.joystickBase, TID.joystickKnob, TID.btnJump, TID.btnMenu, TID.touchMenu];

test.skip(({ browserName }) => browserName !== 'chromium', 'Đa chạm qua CDP chỉ có trên Chromium (T4)');

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function boxOf(locator: Locator, what: string): Promise<Box> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`${what} không hiển thị`);
  return box;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function center(b: Box): { x: number; y: number } {
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function expectMinSize(locator: Locator, what: string): Promise<void> {
  const box = await boxOf(locator, what);
  expect(box.width, `${what} rộng`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
  expect(box.height, `${what} cao`).toBeGreaterThanOrEqual(MIN_TOUCH_PX);
}

const serverX = async (page: Page): Promise<number> => selfOf(await readDebug(page)).server.x;

test.describe('cảm ứng 740×360', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: LANDSCAPE });

  test('bố cục và kích thước nút, menu cảm ứng, chặn cử chỉ trình duyệt, nút toàn màn hình (MOB-01, 04, 08, 11)', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120_000);
    await enterWorld(page, request, { namePrefix: 'Mob' });
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    const joystick = page.getByTestId(TID.joystick);
    const jump = page.getByTestId(TID.btnJump);
    const menu = page.getByTestId(TID.btnMenu);
    for (const el of [joystick, jump, menu]) await expect(el).toBeVisible();
    await expect(page.getByTestId(TID.hudBtnCharacter)).toHaveCount(0); // hàng nút desktop không hiện (A-226)

    const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
    const fullscreen = page.getByTestId(TID.btnFullscreen);
    if (fullscreenEnabled) await expect(fullscreen).toBeVisible();
    else await expect(fullscreen).toHaveCount(0);

    // MOB-11: nút ≥ 48×48; không chồng nhau, không chồng dải HUD trên (HUD-05).
    await expectMinSize(jump, 'btn-jump');
    await expectMinSize(menu, 'btn-menu');
    if (fullscreenEnabled) await expectMinSize(fullscreen, 'btn-fullscreen');
    const boxes = {
      joystick: await boxOf(joystick, 'joystick'),
      jump: await boxOf(jump, 'btn-jump'),
      menu: await boxOf(menu, 'btn-menu'),
      topLeft: await boxOf(page.getByTestId(TID.hudTopLeft), 'hud-top-left'),
      topRight: await boxOf(page.getByTestId(TID.hudTopRight), 'hud-top-right'),
    };
    await attachJson(testInfo, 'touch-layout-740x360', { boxes, fullscreenEnabled });
    for (const [name, box] of [
      ['joystick', boxes.joystick],
      ['btn-jump', boxes.jump],
      ['btn-menu', boxes.menu],
    ] as const) {
      expect(overlaps(box, boxes.topLeft), `${name} chồng hud-top-left`).toBe(false);
      expect(overlaps(box, boxes.topRight), `${name} chồng hud-top-right`).toBe(false);
    }
    expect(overlaps(boxes.jump, boxes.menu), 'btn-jump chồng btn-menu').toBe(false);
    expect(overlaps(boxes.joystick, boxes.jump) || overlaps(boxes.joystick, boxes.menu)).toBe(false);

    // Menu cảm ứng: đúng hai nút, cùng id với bản desktop, mở được cửa sổ thật.
    await menu.tap();
    const touchMenu = page.getByTestId(TID.touchMenu);
    await expect(touchMenu).toBeVisible();
    await expect(touchMenu.locator('button')).toHaveCount(2);
    await expectMinSize(touchMenu.getByTestId(TID.hudBtnCharacter), 'hud-btn-character (menu)');
    await expectMinSize(touchMenu.getByTestId(TID.hudBtnWorldMap), 'hud-btn-world-map (menu)');
    await touchMenu.getByTestId(TID.hudBtnWorldMap).tap();
    await expect(page.getByTestId(TID.worldMapWindow)).toBeVisible();
    await page.getByTestId(TID.worldMapWindowClose).tap();
    await expect(page.getByTestId(TID.worldMapWindow)).toHaveCount(0);

    // MOB-04: CSS chặn cuộn/zoom/bôi đen, chặn menu ngữ cảnh và kéo 2 ngón.
    const css = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="game-screen"]');
      const html = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      return {
        touchAction: root === null ? '' : getComputedStyle(root).touchAction,
        overscroll: [html.overscrollBehaviorY, body.overscrollBehaviorY],
        userSelect: [html.userSelect, body.userSelect],
      };
    });
    expect(css).toEqual({ touchAction: 'none', overscroll: ['none', 'none'], userSelect: ['none', 'none'] });
    const contextMenuPrevented = await page.evaluate(() => {
      const host = document.querySelector('[data-testid="game-host"]');
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      host?.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(contextMenuPrevented).toBe(true);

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
    } finally {
      await touch.detach();
    }
    const moves = await page.evaluate(
      () => (window as Window & { __e2eTouchMoves?: { touches: number; prevented: boolean }[] }).__e2eTouchMoves ?? [],
    );
    const multi = moves.filter((m) => m.touches >= 2);
    expect(multi.length).toBeGreaterThan(0);
    expect(multi.every((m) => m.prevented)).toBe(true);
    expect(await page.evaluate(() => [window.scrollX, window.scrollY, window.visualViewport?.scale ?? 1])).toEqual([
      0, 0, 1,
    ]);
  });

  test('đa chạm: vừa chạy vừa nhảy; nghiêng 30 % đi bộ ≈ 110 px/s; màn dọc khoá điều khiển, xoay lại không tải lại (MOB-02, 03, 05)', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(150_000);
    const frames = recordSocketFrames(page);
    await enterWorld(page, request, { namePrefix: 'Tch' });
    const zone = await boxOf(page.getByTestId(TID.joystick), 'joystick');
    const jump = center(await boxOf(page.getByTestId(TID.btnJump), 'btn-jump'));
    const origin = { id: 1, x: zone.x + 120, y: zone.y + zone.height - 80 };
    const touch = await CdpTouch.open(page);
    try {
      // MOB-03: ngón 1 kéo joystick sang phải 80 % (chạy), ngón 2 chạm btn-jump cùng lúc.
      const start = selfOf(await readDebug(page)).server;
      let from = frames.frames.length;
      await touch.start([origin]);
      await expect(page.getByTestId(TID.joystickBase)).toBeVisible();
      await expect(page.getByTestId(TID.joystickKnob)).toBeVisible();
      const held = await touch.drag(origin, { x: origin.x + 0.8 * JOYSTICK_RADIUS_PX, y: origin.y });
      await page.waitForTimeout(300);
      await touch.start([held, { id: 2, ...jump }]);
      await page.waitForTimeout(120);
      await touch.move([held]); // nhả ngón 2, ngón 1 vẫn giữ
      await page.waitForTimeout(900);
      await touch.end();
      await expect(page.getByTestId(TID.joystickBase)).toHaveCount(0);
      const run = selfSamples(frames, from);
      const maxX = Math.max(...run.map((s) => s.x));
      const minY = Math.min(...run.map((s) => s.y));
      await attachJson(testInfo, 'run-and-jump', { start, maxX, minY, samples: run.length });
      expect(maxX - start.x).toBeGreaterThan(150); // đã chạy sang phải
      expect(start.y - minY).toBeGreaterThan(60); // đã nhảy trong lúc chạy

      // MOB-02, A-227: nghiêng 30 % (< 50 %) → đi bộ; tốc độ theo từng tick server (support/motion.ts).
      await page.waitForTimeout(600);
      from = frames.frames.length;
      await touch.start([origin]);
      await touch.drag(origin, { x: origin.x + 0.3 * JOYSTICK_RADIUS_PX, y: origin.y });
      await page.waitForTimeout(2_400);
      await touch.end();
      const walk = measureGroundSpeed(selfSamples(frames, from), WALK_SPEED);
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
      await page.waitForTimeout(300);
      const frozenX = await serverX(page);
      const p = { id: 3, x: 90, y: PORTRAIT.height - 200 };
      await touch.start([p]);
      await touch.drag(p, { x: p.x + 0.8 * JOYSTICK_RADIUS_PX, y: p.y });
      await page.waitForTimeout(700);
      await touch.end();
      expect(await serverX(page)).toBeCloseTo(frozenX, 1);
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
      await expect.poll(() => serverX(page), { timeout: 3_000 }).toBeGreaterThan(x0 + 30);
      await touch.end();
    } finally {
      await touch.detach();
    }
  });
});

test.describe('desktop dùng chuột', () => {
  test('không có joystick, nút nhảy, nút menu, nút toàn màn hình; cửa sổ dọc cũng không có lớp phủ xoay (MOB-01, A-228)', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    await enterWorld(page, request, { namePrefix: 'Dsk' });
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
    await expect(page.getByTestId(TID.hudBtnCharacter)).toBeVisible();
    await expect(page.getByTestId(TID.hudBtnWorldMap)).toBeVisible();
    for (const id of [...TOUCH_ELEMENTS, TID.btnFullscreen, TID.rotateDeviceOverlay]) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await page.setViewportSize(PORTRAIT);
    await page.waitForTimeout(500);
    await expect(page.getByTestId(TID.rotateDeviceOverlay)).toHaveCount(0);
  });
});

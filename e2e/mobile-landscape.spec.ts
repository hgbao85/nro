// E2E điều khiển cảm ứng màn ngang (P1-48; NT1-36; QA MOB-01, 04, 08, 11) trên cả ba trình duyệt. Thiết bị
// `pointer: coarse` giả lập (hasTouch + isMobile, 740×360): joystick động nửa trái, `btn-jump`, `btn-menu` mở
// `touch-menu` (ba mục, gồm `hud-btn-settings`); mọi nút ≥ 48×48 CSS px, không chồng dải HUD trên (A-226); trình duyệt
// không chiếm thao tác (touch-action, overscroll, user-select, menu ngữ cảnh); nút toàn màn hình chỉ khi
// `document.fullscreenEnabled`. Khung chat cảm ứng (A-309): nút `chat-toggle` 48×48 bên trái `btn-jump` không chồng nút
// nào, chạm mở và focus ô nhập, gửi xong giữ focus, dòng xem nhanh không chồng nút (kiểm ngay sau khi thu gọn, trong
// CHAT_PEEK_MS = 8 s kể từ lúc nhận), mở lại + gửi tin thứ hai rồi chạm nút nhảy thì hết gõ và nhảy ngay (QA-P1-15).
// Desktop dùng chuột không có phần tử cảm ứng nào.
// Phần cần kéo/đa chạm (vừa chạy vừa nhảy, nghiêng 30 %, màn dọc khoá điều khiển, kéo 2 ngón, kéo joystick khi gõ chat)
// ở e2e/mobile-touch-cdp.spec.ts (chỉ Chromium, A-350).
import { boxOf, expectMinSize, overlaps, type Box } from './support/boxes';
import { expect, test } from './support/fixtures';
import { enterWorld, installPageSocketOrder, readPageSocketOrder } from './support/game';
import { attachJson } from './support/machine-load';
import { pageWindow } from './support/page-watch';
import { sharedGame } from './support/shared';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';

const LANDSCAPE = { width: 740, height: 360 };
const PORTRAIT = { width: 375, height: 812 };
const { Buttons } = sharedGame;
const TOUCH_ELEMENTS = [TID.joystick, TID.joystickBase, TID.joystickKnob, TID.btnJump, TID.btnMenu, TID.touchMenu];

test.describe('cảm ứng 740×360', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: LANDSCAPE });

  test('bố cục và kích thước nút, menu cảm ứng, chặn cử chỉ trình duyệt, nút toàn màn hình (MOB-01, 04, 08, 11)', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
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
    for (const [what, box] of [
      ['joystick', boxes.joystick],
      ['btn-jump', boxes.jump],
      ['btn-menu', boxes.menu],
    ] as const) {
      expect(overlaps(box, boxes.topLeft), `${what} chồng hud-top-left`).toBe(false);
      expect(overlaps(box, boxes.topRight), `${what} chồng hud-top-right`).toBe(false);
    }
    expect(overlaps(boxes.jump, boxes.menu), 'btn-jump chồng btn-menu').toBe(false);
    expect(overlaps(boxes.joystick, boxes.jump) || overlaps(boxes.joystick, boxes.menu)).toBe(false);

    // Menu cảm ứng: đúng ba nút (C8.4), cùng id với bản desktop, mở được cửa sổ thật.
    await menu.tap();
    const touchMenu = page.getByTestId(TID.touchMenu);
    await expect(touchMenu).toBeVisible();
    await expect(touchMenu.locator('button')).toHaveCount(3);
    await expectMinSize(touchMenu.getByTestId(TID.hudBtnCharacter), 'hud-btn-character (menu)');
    await expectMinSize(touchMenu.getByTestId(TID.hudBtnWorldMap), 'hud-btn-world-map (menu)');
    await expectMinSize(touchMenu.getByTestId(TID.hudBtnSettings), 'hud-btn-settings (menu)');
    await touchMenu.getByTestId(TID.hudBtnWorldMap).tap();
    await expect(page.getByTestId(TID.worldMapWindow)).toBeVisible();
    await page.getByTestId(TID.worldMapWindowClose).tap();
    await expect(page.getByTestId(TID.worldMapWindow)).toHaveCount(0);

    // MOB-04: CSS chặn cuộn/zoom/bôi đen, chặn menu ngữ cảnh (kéo 2 ngón: mobile-touch-cdp.spec.ts).
    // WebKit của Playwright trên Windows chưa có `overscroll-behavior` (thuộc tính đọc ra undefined): chỉ kiểm khi trình
    // duyệt hỗ trợ (A-350); `touch-action` và `user-select` kiểm ở mọi trình duyệt.
    const css = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="game-screen"]');
      const html = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      const supported = CSS.supports('overscroll-behavior-y', 'none');
      return {
        touchAction: root === null ? '' : getComputedStyle(root).touchAction,
        overscroll: supported ? [html.overscrollBehaviorY, body.overscrollBehaviorY] : null,
        userSelect: [html.userSelect, body.userSelect],
      };
    });
    await attachJson(testInfo, 'touch-css', css);
    expect(css.touchAction).toBe('none');
    expect(css.userSelect).toEqual(['none', 'none']);
    if (css.overscroll !== null) expect(css.overscroll).toEqual(['none', 'none']);
    const contextMenuPrevented = await page.evaluate(() => {
      const host = document.querySelector('[data-testid="game-host"]');
      const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      host?.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(contextMenuPrevented).toBe(true);
  });

  test('khung chat cảm ứng: nút chat không chồng nút nào; chạm mở + focus; Enter gửi giữ focus; xem nhanh không chồng nút (A-309); chạm nút nhảy hết gõ và nhảy ngay (QA-P1-15)', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    await installPageSocketOrder(page);
    await enterWorld(page, request, { namePrefix: 'Mch' });
    const chat = page.getByTestId(TID.chat);
    const toggle = page.getByTestId(TID.chatToggle);
    await expect(chat).toHaveAttribute('data-touch-mode', 'true');
    await expect(chat).toHaveAttribute('data-expanded', 'false');
    await expectMinSize(toggle, 'chat-toggle');
    const controls: Record<string, Box> = {
      'btn-jump': await boxOf(page.getByTestId(TID.btnJump), 'btn-jump'),
      'btn-menu': await boxOf(page.getByTestId(TID.btnMenu), 'btn-menu'),
      'chat-toggle': await boxOf(toggle, 'chat-toggle'),
    };
    const fullscreen = page.getByTestId(TID.btnFullscreen);
    if ((await fullscreen.count()) > 0) controls['btn-fullscreen'] = await boxOf(fullscreen, 'btn-fullscreen');
    const strips = {
      'hud-top-left': await boxOf(page.getByTestId(TID.hudTopLeft), 'hud-top-left'),
      'hud-top-right': await boxOf(page.getByTestId(TID.hudTopRight), 'hud-top-right'),
    };
    const toggleBox = controls['chat-toggle'];
    if (toggleBox === undefined) throw new Error('thiếu chat-toggle');
    for (const [id, box] of Object.entries({ ...controls, ...strips })) {
      if (id !== 'chat-toggle') expect(overlaps(toggleBox, box), `chat-toggle chồng ${id}`).toBe(false);
    }
    expect(toggleBox.x, 'chat-toggle không nằm trong nửa joystick').toBeGreaterThanOrEqual(LANDSCAPE.width / 2);

    // Chạm nút chat: khung mở rộng và ô nhập được focus ngay trong thao tác chạm (bàn phím ảo mở được).
    await toggle.tap();
    await expect(chat).toHaveAttribute('data-expanded', 'true');
    const input = page.getByTestId(TID.chatInput);
    await expect(input).toBeFocused();

    // Gửi một tin (cảm ứng: Enter gửi và giữ focus), thu gọn ngay → dòng xem nhanh không chồng nút nào, không bắt chạm.
    // Dòng xem nhanh chỉ hiện CHAT_PEEK_MS = 8 s sau lúc nhận (hằng sản phẩm): không đặt bước chờ nào khác vào giữa.
    const text = `peek ${Date.now() % 100_000}`;
    await input.fill(text);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(TID.chatLineText).filter({ hasText: text })).toHaveCount(1);
    await expect(input).toBeFocused();
    await toggle.tap();
    await expect(chat).toHaveAttribute('data-expanded', 'false');
    const peekLines = page.getByTestId(TID.chatPeekLine);
    await expect(peekLines.filter({ hasText: text })).toHaveCount(1);
    expect(await page.getByTestId(TID.chatPeek).evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
    const peekBoxes: Box[] = [];
    for (let i = 0; i < (await peekLines.count()); i += 1) {
      const line = await boxOf(peekLines.nth(i), `chat-peek-line ${i}`);
      peekBoxes.push(line);
      for (const [id, box] of Object.entries(controls)) {
        expect(overlaps(line, box), `dòng xem nhanh ${i} chồng ${id}`).toBe(false);
      }
    }
    await attachJson(testInfo, 'touch-chat-740x360', { controls, strips, peekBoxes });

    // Mở lại (focus ô nhập, A-334) và gửi tin thứ hai: ô chat còn focus sau khi gửi, đúng tiền đề của QA-P1-15.
    await toggle.tap();
    await expect(chat).toHaveAttribute('data-expanded', 'true');
    await expect(input).toBeFocused();
    const text2 = `jump ${Date.now() % 100_000}`;
    await input.fill(text2);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId(TID.chatLineText).filter({ hasText: text2 })).toHaveCount(1);
    await expect(input).toBeFocused();

    // QA-P1-15: chạm nút nhảy lúc ô chat còn focus → hết gõ (ô chat mất focus, khung vẫn mở) và nhảy ngay lần chạm đó.
    const beforeJump = await page.evaluate(() => performance.now());
    await page.getByTestId(TID.btnJump).tap();
    await expect(input).not.toBeFocused();
    await expect(chat).toHaveAttribute('data-expanded', 'true');
    const jumpInputs = async () =>
      (await readPageSocketOrder(page)).filter(
        (f) =>
          f.dir === 'sent' &&
          f.event === 'move:input' &&
          f.at >= beforeJump &&
          Array.isArray(f.args[0]) &&
          (Number(f.args[0][1]) & Buttons.JUMP) !== 0,
      ).length;
    await expect
      .poll(jumpInputs, { timeout: WAIT.stateMs, message: 'move:input mang bit JUMP sau lần chạm' })
      .toBeGreaterThan(0);
  });
});

test.describe('desktop dùng chuột', () => {
  test('không có joystick, nút nhảy, nút menu, nút toàn màn hình; cửa sổ dọc cũng không có lớp phủ xoay (MOB-01, A-228)', async ({
    page,
    request,
  }) => {
    test.setTimeout(240_000);
    await enterWorld(page, request, { namePrefix: 'Dsk' });
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
    await expect(page.getByTestId(TID.hudBtnCharacter)).toBeVisible();
    await expect(page.getByTestId(TID.hudBtnWorldMap)).toBeVisible();
    for (const id of [...TOUCH_ELEMENTS, TID.btnFullscreen, TID.rotateDeviceOverlay]) {
      await expect(page.getByTestId(id), id).toHaveCount(0);
    }
    await page.setViewportSize(PORTRAIT);
    await pageWindow(page, 500, 10); // cửa sổ quan sát trong trang sau khi đổi cỡ
    await expect(page.getByTestId(TID.rotateDeviceOverlay)).toHaveCount(0);
  });
});

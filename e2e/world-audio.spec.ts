// E2E âm thanh (D-45 phần M3; P1-40; QA WLD-18; AS-009, AS-010), chạy trên cả ba trình duyệt: chưa thao tác thì chưa
// mở khoá và không phát gì; thao tác đầu tiên sau khi màn Game hiện (A-217) mở khoá và phát nhạc nền theo `music` của
// map; nhảy phát `sfx_jump`; bấm nút trong màn Game phát `sfx_ui_click`; chạm `btn-jump` (data-sfx="off") chỉ phát
// tiếng nhảy, không có tiếng bấm nút (A-225). Hai thanh âm lượng nằm trong cửa sổ Cài đặt, kiểm ở settings.spec.ts.
// Đọc trạng thái qua `__DW_DEBUG__.audio` (A-229). Trình duyệt không có Web Audio (WebKit của Playwright trên Windows)
// thì bỏ qua (A-350). Các khoảng "không phát thêm" là cửa sổ quan sát trong trang (đủ thời
// gian và đủ số frame, support/page-watch.ts), không phải giấc ngủ cố định.
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import { enterWorld, readDebug, selfOf } from './support/game';
import { attachJson } from './support/machine-load';
import { pageWindow, trackJump } from './support/page-watch';
import { skipWithoutWebAudio } from './support/settings';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';

const sfxPlayed = async (page: Page): Promise<number> => (await readDebug(page)).audio.sfxPlayed;

/** Thao tác đầu tiên bằng phím không gây di chuyển (Shift = WALK) → mở khoá, nhạc nền của dawn_village. */
async function unlockByKeypress(page: Page): Promise<void> {
  await page.keyboard.press('ShiftLeft');
  await expect
    .poll(async () => (await readDebug(page)).audio, { timeout: WAIT.stateMs })
    .toMatchObject({ unlocked: true, music: 'bgm_village' });
}

test.describe('desktop', () => {
  test('chưa thao tác thì im lặng; phím đầu tiên mở khoá + nhạc nền; nhảy và bấm nút có tiếng', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    await skipWithoutWebAudio(page);
    await enterWorld(page, request, { namePrefix: 'Aud' }); // cú bấm `char-play` ở màn trước không tính (A-217)
    const silent = (await readDebug(page)).audio;
    expect(silent).toMatchObject({ unlocked: false, music: null, sfxPlayed: 0 });
    await pageWindow(page, 1_000, 20); // vẫn im lặng khi không ai thao tác
    expect((await readDebug(page)).audio).toMatchObject({ unlocked: false, music: null, sfxPlayed: 0 });

    await unlockByKeypress(page);
    const beforeJump = await sfxPlayed(page);
    const jump = await trackJump(page);
    await page.keyboard.press('Space');
    await expect.poll(() => sfxPlayed(page), { timeout: WAIT.stateMs }).toBe(beforeJump + 1); // sfx_jump đúng 1 lần
    await jump.landed(WAIT.stateMs);
    await jump.stop();
    await pageWindow(page, 300, 5); // tiếp đất không phát thêm
    expect(await sfxPlayed(page)).toBe(beforeJump + 1);

    const beforeClick = await sfxPlayed(page);
    await page.getByTestId(TID.hudBtnCharacter).click();
    await expect(page.getByTestId(TID.characterInfoWindow)).toBeVisible();
    await expect.poll(() => sfxPlayed(page)).toBe(beforeClick + 1); // sfx_ui_click
    await page.keyboard.press('Escape'); // đóng bằng phím: không phải cú bấm nút
    await expect(page.getByTestId(TID.characterInfoWindow)).toHaveCount(0);
    await pageWindow(page, 300, 5);
    expect(await sfxPlayed(page)).toBe(beforeClick + 1);
    await attachJson(testInfo, 'audio', (await readDebug(page)).audio);
  });
});

test.describe('cảm ứng', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 360 } });

  test('chạm btn-jump: nhân vật nhảy, chỉ có tiếng nhảy, không có tiếng bấm nút', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    await skipWithoutWebAudio(page);
    await enterWorld(page, request, { namePrefix: 'Aut' });
    await expect(page.getByTestId(TID.btnJump)).toBeVisible();
    await expect(page.getByTestId(TID.btnJump)).toHaveAttribute('data-sfx', 'off');
    await unlockByKeypress(page);
    const y0 = selfOf(await readDebug(page)).predicted.y;
    const before = await sfxPlayed(page);
    const jump = await trackJump(page);
    await page.getByTestId(TID.btnJump).tap();
    await expect.poll(() => sfxPlayed(page), { timeout: WAIT.stateMs }).toBe(before + 1); // sfx_jump
    await jump.landed(WAIT.stateMs);
    await pageWindow(page, 300, 5);
    const after = await readDebug(page);
    const apex = y0 - (await jump.stop());
    await attachJson(testInfo, 'tap-jump', { before, after: after.audio.sfxPlayed, apex });
    expect(apex).toBeGreaterThan(50); // đã nhảy thật
    expect(after.audio.sfxPlayed).toBe(before + 1); // không cộng sfx_ui_click
  });
});

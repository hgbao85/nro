// E2E âm thanh (D-45 phần M3; P1-40; QA WLD-18; AS-009, AS-010): chưa thao tác thì chưa mở khoá và không phát gì; thao
// tác đầu tiên sau khi màn Game hiện (A-217) mở khoá và phát nhạc nền theo `music` của map; nhảy phát `sfx_jump`;
// bấm nút trong màn Game phát `sfx_ui_click`; chạm `btn-jump` (data-sfx="off") chỉ phát tiếng nhảy, không có tiếng
// bấm nút (A-225). Thanh âm lượng thuộc M4 (SD-4). Đọc trạng thái qua `__DW_DEBUG__.audio` (A-229).
import { expect, test, type Page } from '@playwright/test';
import { enterWorld, readDebug, selfOf, trackMinStepY } from './support/game';
import { attachJson } from './support/machine-load';
import { TID } from './support/test-ids';

test.skip(({ browserName }) => browserName !== 'chromium', 'Spec nặng chỉ chạy trên Chromium (T4)');

const sfxPlayed = async (page: Page): Promise<number> => (await readDebug(page)).audio.sfxPlayed;

/** Thao tác đầu tiên bằng phím không gây di chuyển (Shift = WALK) → mở khoá, nhạc nền của dawn_village. */
async function unlockByKeypress(page: Page): Promise<void> {
  await page.keyboard.press('ShiftLeft');
  await expect
    .poll(async () => (await readDebug(page)).audio, { timeout: 10_000 })
    .toMatchObject({ unlocked: true, music: 'bgm_village' });
}

test.describe('desktop', () => {
  test('chưa thao tác thì im lặng; phím đầu tiên mở khoá + nhạc nền; nhảy và bấm nút có tiếng', async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(120_000);
    await enterWorld(page, request, { namePrefix: 'Aud' }); // cú bấm `char-play` ở màn trước không tính (A-217)
    const silent = (await readDebug(page)).audio;
    expect(silent).toMatchObject({ unlocked: false, music: null, sfxPlayed: 0 });
    await page.waitForTimeout(1_000); // vẫn im lặng khi không ai thao tác
    expect((await readDebug(page)).audio).toMatchObject({ unlocked: false, music: null, sfxPlayed: 0 });

    await unlockByKeypress(page);
    const beforeJump = await sfxPlayed(page);
    await page.keyboard.down('Space');
    await page.waitForTimeout(80);
    await page.keyboard.up('Space');
    await expect.poll(() => sfxPlayed(page)).toBe(beforeJump + 1); // sfx_jump đúng một lần cho một cú nhảy
    await page.waitForTimeout(800); // tiếp đất không phát thêm
    expect(await sfxPlayed(page)).toBe(beforeJump + 1);

    const beforeClick = await sfxPlayed(page);
    await page.getByTestId(TID.hudBtnCharacter).click();
    await expect(page.getByTestId(TID.characterInfoWindow)).toBeVisible();
    await expect.poll(() => sfxPlayed(page)).toBe(beforeClick + 1); // sfx_ui_click
    await page.keyboard.press('Escape'); // đóng bằng phím: không phải cú bấm nút
    await expect(page.getByTestId(TID.characterInfoWindow)).toHaveCount(0);
    await page.waitForTimeout(300);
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
    test.setTimeout(120_000);
    await enterWorld(page, request, { namePrefix: 'Aut' });
    await expect(page.getByTestId(TID.btnJump)).toBeVisible();
    await expect(page.getByTestId(TID.btnJump)).toHaveAttribute('data-sfx', 'off');
    await unlockByKeypress(page);
    const y0 = selfOf(await readDebug(page)).predicted.y;
    const before = await sfxPlayed(page);
    const tracker = await trackMinStepY(page);
    await page.getByTestId(TID.btnJump).tap();
    await expect.poll(() => sfxPlayed(page)).toBe(before + 1); // sfx_jump
    await page.waitForTimeout(1_000);
    const after = await readDebug(page);
    const apex = y0 - (await tracker.stop());
    await attachJson(testInfo, 'tap-jump', { before, after: after.audio.sfxPlayed, apex });
    expect(apex).toBeGreaterThan(50); // đã nhảy thật
    expect(after.audio.sfxPlayed).toBe(before + 1); // không cộng sfx_ui_click
  });
});

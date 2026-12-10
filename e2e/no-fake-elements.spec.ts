// E2E "không nút giả" (NT1-34; D-07, D-40, D-45; C10; MASTER_SPEC Phần 17): chạy trên chromium, firefox và webkit.
// Quét mọi màn (đăng nhập, đăng ký + modal điều khoản, quên mật khẩu, đặt lại mật khẩu, bảo trì qua route, chọn và tạo
// nhân vật, màn Game ở chế độ PC và cảm ứng kèm menu cảm ứng, khung chat mở rộng, từng cửa sổ đang mở): không có
// `data-testid`, `aria-label`, `title` hay chữ của nút/liên kết nào cho đánh thường, kỹ năng, túi đồ, nhiệm vụ, cửa
// hàng, đệ tử, bạn bè, bang hội, tổ đội, giao dịch (support/feature-scan.ts). Mọi nút bấm được của màn Game nằm trong
// danh sách đã biết và được bấm thử, mỗi nút có tác dụng quan sát được; nút toàn màn hình chỉ có khi
// `document.fullscreenEnabled`. Hai lối thoát của cửa sổ Cài đặt được bấm cuối cùng.
import type { Page } from '@playwright/test';
import { vi } from '../apps/client/src/i18n/vi';
import { createCharacterViaApi, registerViaApi } from './support/api';
import { enabledButtons, forbiddenFeatureHits } from './support/feature-scan';
import { expect, test } from './support/fixtures';
import { playFromCharacterSelect, readDebug, selfOf } from './support/game';
import { attachJson } from './support/machine-load';
import { logoutViaSettings } from './support/settings';
import { trackJump } from './support/page-watch';
import { WAIT } from './support/sla';
import { TID } from './support/test-ids';
import { APP_READY_TIMEOUT_MS, gotoLogin, loginViaUi, openApp } from './support/ui';
import { characterName, newAccount } from './support/unique';

/** A-188: WebKit sinh texture thủ tục trên luồng chính, vào thế giới chậm hơn. */
const ENTER_MS: Readonly<Record<string, number>> = { chromium: WAIT.enterMs, firefox: WAIT.enterMs, webkit: 180_000 };
const WINDOWS = [
  { button: TID.hudBtnCharacter, window: TID.characterInfoWindow, extra: [] as string[] },
  { button: TID.hudBtnWorldMap, window: TID.worldMapWindow, extra: [] as string[] },
  {
    button: TID.hudBtnSettings,
    window: TID.settingsWindow,
    extra: [TID.settingsToCharacterSelect, TID.settingsLogout],
  },
] as const;

const sorted = (ids: readonly string[]): string[] => [...ids].sort();

async function openAndCloseWindows(page: Page, scan: (label: string) => Promise<void>, menu: boolean): Promise<void> {
  for (const w of WINDOWS) {
    if (menu) {
      await page.getByTestId(TID.btnMenu).click();
      await expect(page.getByTestId(TID.touchMenu)).toBeVisible();
      await page.getByTestId(TID.touchMenu).getByTestId(w.button).click();
    } else {
      await page.getByTestId(w.button).click();
    }
    await expect(page.getByTestId(w.window)).toBeVisible();
    await scan(`${menu ? 'touch' : 'pc'} ${w.window}`);
    expect(await enabledButtons(page, w.window), w.window).toEqual(sorted([`${w.window}-close`, ...w.extra]));
    await page.getByTestId(`${w.window}-close`).click();
    await expect(page.getByTestId(w.window)).toHaveCount(0);
  }
}

async function setControlMode(page: Page, testId: string): Promise<void> {
  await page.keyboard.press('KeyO');
  await expect(page.getByTestId(TID.settingsWindow)).toBeVisible();
  await page.getByTestId(testId).check();
  await page.getByTestId(TID.settingsWindowClose).click();
  await expect(page.getByTestId(TID.settingsWindow)).toHaveCount(0);
}

test('NT1-34: không có phần tử của tính năng chưa có ở mọi màn; mọi nút của màn Game có tác dụng thật', async ({
  page,
  request,
  browserName,
}, testInfo) => {
  test.setTimeout(600_000);
  const report: Record<string, string[]> = {};
  const scan = async (label: string): Promise<void> => {
    const hits = await forbiddenFeatureHits(page);
    report[label] = hits;
    expect.soft(hits, label).toEqual([]);
  };

  // Các màn ngoài game.
  await gotoLogin(page);
  await scan('login');
  await page.getByTestId(TID.loginToRegister).click();
  await expect(page.getByTestId(TID.registerScreen)).toBeVisible();
  await scan('register');
  await page.getByTestId(TID.registerViewTerms).click();
  await expect(page.getByTestId(TID.termsContent)).toBeVisible();
  await scan('terms-modal');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(TID.termsModal)).toHaveCount(0);
  await page.getByTestId('register-to-login').click();
  await page.getByTestId(TID.loginToForgot).click();
  await expect(page.getByTestId(TID.forgotScreen)).toBeVisible();
  await scan('forgot');
  await openApp(page, `/reset-password?token=${'A'.repeat(43)}`);
  await expect(page.getByTestId(TID.resetScreen)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });
  await scan('reset');
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'MAINTENANCE', message: 'x' } }),
    }),
  );
  await openApp(page);
  await expect(page.getByTestId(TID.maintenanceScreen)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });
  await scan('maintenance');
  await page.unroute('**/api/auth/refresh');

  const account = newAccount();
  const token = await registerViaApi(request, account);
  await createCharacterViaApi(request, token, characterName('Nfe'));
  await gotoLogin(page);
  await loginViaUi(page, account);
  await expect(page.getByTestId(TID.charSelectScreen)).toBeVisible();
  await expect(page.getByTestId(TID.charListItem)).toHaveCount(1);
  await scan('character-select');
  await page.getByTestId(TID.charCreateOpen).click();
  await expect(page.getByTestId(TID.charCreateScreen)).toBeVisible();
  await scan('character-create');
  await page.getByTestId('char-create-cancel').click();
  await playFromCharacterSelect(page, ENTER_MS[browserName] ?? 60_000);

  // Màn Game, chế độ PC: đúng 4 nút; mỗi cửa sổ mở/đóng được; khung chat mở rộng có Gửi và Thu gọn.
  await scan('game-pc');
  expect(await enabledButtons(page, TID.gameScreen)).toEqual(
    sorted([TID.hudBtnCharacter, TID.hudBtnWorldMap, TID.hudBtnSettings, TID.chatToggle]),
  );
  await openAndCloseWindows(page, scan, false);
  await page.getByTestId(TID.chatToggle).click();
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'true');
  await scan('chat-expanded');
  expect(await enabledButtons(page, TID.chat)).toEqual(sorted([TID.chatSend, TID.chatToggle]));
  const text = `nfe ${Date.now() % 100_000}`;
  await page.getByTestId(TID.chatInput).fill(text);
  await page.getByTestId(TID.chatSend).click();
  await expect(page.getByTestId(TID.chatLineText).filter({ hasText: text })).toHaveCount(1);
  await page.getByTestId(TID.chatToggle).click();
  await expect(page.getByTestId(TID.chat)).toHaveAttribute('data-expanded', 'false');

  // Chế độ cảm ứng (chọn trong Cài đặt): nhảy, menu (3 mục mở 3 cửa sổ), chat, toàn màn hình nếu trình duyệt hỗ trợ.
  await setControlMode(page, TID.settingsControlModeMobile);
  const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled === true);
  const touchButtons = [TID.btnJump, TID.btnMenu, TID.chatToggle, ...(fullscreenEnabled ? [TID.btnFullscreen] : [])];
  await expect(page.getByTestId(TID.btnMenu)).toBeVisible();
  await scan('game-touch');
  expect(await enabledButtons(page, TID.gameScreen)).toEqual(sorted(touchButtons));
  await expect(page.getByTestId(TID.btnFullscreen)).toHaveCount(fullscreenEnabled ? 1 : 0);
  await page.getByTestId(TID.btnMenu).click();
  await expect(page.getByTestId(TID.touchMenu)).toBeVisible();
  await scan('touch-menu');
  expect(await enabledButtons(page, TID.touchMenu)).toEqual(
    sorted([TID.hudBtnCharacter, TID.hudBtnWorldMap, TID.hudBtnSettings]),
  );
  await page.getByTestId(TID.btnMenu).click();
  await expect(page.getByTestId(TID.touchMenu)).toHaveCount(0);
  await openAndCloseWindows(page, scan, true);
  const y0 = selfOf(await readDebug(page)).predicted.y;
  const tracker = await trackJump(page);
  await page.getByTestId(TID.btnJump).click();
  await tracker.landed(WAIT.stateMs);
  const apex = y0 - (await tracker.stop());
  expect(apex, 'btn-jump làm nhân vật nhảy').toBeGreaterThan(50);
  if (fullscreenEnabled) {
    const fs = page.getByTestId(TID.btnFullscreen);
    await fs.click();
    await expect(fs).toHaveAttribute('aria-pressed', 'true');
    await expect(fs).toHaveAttribute('aria-label', vi.hud.exitFullscreen);
    await fs.click();
    await expect(fs).toHaveAttribute('aria-pressed', 'false');
  }
  await setControlMode(page, TID.settingsControlModePc);
  await expect(page.getByTestId(TID.btnMenu)).toHaveCount(0);

  // Hai lối thoát của Cài đặt.
  await page.keyboard.press('KeyO');
  await page.getByTestId(TID.settingsToCharacterSelect).click();
  await expect(page.getByTestId(TID.charSelectScreen)).toBeVisible();
  await playFromCharacterSelect(page, ENTER_MS[browserName] ?? 60_000);
  await logoutViaSettings(page); // phím O → Đăng xuất → màn Đăng nhập kèm LOGGED_OUT (bấm lại nếu server bận 503)
  await scan('login-after-logout');
  await attachJson(testInfo, 'forbidden-scan', { browserName, fullscreenEnabled, report });
});

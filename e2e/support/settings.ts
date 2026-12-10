// Thao tác cửa sổ Cài đặt qua UI (P1-46; C6; D-45, A-310): mở bằng phím O hoặc nút `hud-btn-settings`, kéo thanh âm
// lượng bằng `locator.fill('30')` (sự kiện `input` như khi kéo), đọc lại `__DW_DEBUG__.audio` và `localStorage`.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { format } from '../../apps/client/src/i18n/format';
import { vi } from '../../apps/client/src/i18n/vi';
import { BUSY_RETRIES, noteBusyRetry } from './busy';
import { readDebug, type DwDebugSnapshot } from './game';
import { TID } from './test-ids';

/** Khoá localStorage của settings-store (D-45). */
export const SETTINGS_STORAGE_KEY = 'dw:settings';

export type AudioState = DwDebugSnapshot['audio'];

/** Phím O ở màn chơi → cửa sổ Cài đặt hiện. */
export async function openSettingsWithKey(page: Page): Promise<Locator> {
  await page.keyboard.press('KeyO');
  const win = page.getByTestId(TID.settingsWindow);
  await expect(win).toBeVisible();
  return win;
}

/** Đóng bằng nút X của cửa sổ. */
export async function closeSettings(page: Page): Promise<void> {
  await page.getByTestId(TID.settingsWindowClose).click();
  await expect(page.getByTestId(TID.settingsWindow)).toHaveCount(0);
}

/**
 * Đặt thanh trượt (0–100) như kéo rồi nhả: `fill` phát sự kiện `input`, rồi `pointerup` (thanh hiệu ứng phát tiếng nghe
 * thử khi nhả, A-310); chờ chữ giá trị "{v}%" cập nhật.
 */
export async function setVolume(page: Page, testId: string, percent: number): Promise<void> {
  const slider = page.getByTestId(testId);
  await slider.fill(String(percent));
  await slider.dispatchEvent('pointerup');
  await expect(page.getByTestId(`${testId}-value`)).toHaveText(format(vi.settings.volumeValue, { v: percent }));
}

export async function readAudio(page: Page): Promise<AudioState> {
  return (await readDebug(page)).audio;
}

/** Nội dung `localStorage['dw:settings']` đã parse (null nếu chưa có). */
export async function readStoredSettings(page: Page): Promise<unknown> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return raw;
    }
  }, SETTINGS_STORAGE_KEY);
}

/**
 * Bỏ qua test đang chạy nếu trình duyệt không có Web Audio: bản WebKit của Playwright trên Windows không có
 * `AudioContext` (A-350), client vẫn chạy nhưng không bao giờ mở khoá âm thanh. Gọi được cả khi trang còn trống.
 */
export async function skipWithoutWebAudio(page: Page): Promise<void> {
  test.skip(!(await hasWebAudio(page)), 'Trình duyệt không có Web Audio (WebKit của Playwright trên Windows, A-350)');
}

/** Trình duyệt có `AudioContext` không (WebKit của Playwright trên Windows không có, A-350). */
export function hasWebAudio(page: Page): Promise<boolean> {
  return page.evaluate(() => typeof (window as Window & { AudioContext?: unknown }).AudioContext === 'function');
}

/**
 * Đăng xuất trong cửa sổ Cài đặt (mở bằng O) và chờ về màn Đăng nhập kèm `LOGGED_OUT`. Server quá bận trả 503 thì cửa
 * sổ hiện `settings-error` và nút Đăng xuất là nút thử lại (C6.2): bấm lại như người chơi, tối đa `BUSY_RETRIES` lần.
 */
export async function logoutViaSettings(page: Page): Promise<void> {
  await openSettingsWithKey(page);
  const logout = page.getByTestId(TID.settingsLogout);
  const notice = page.getByTestId(TID.loginNotice);
  const error = page.getByTestId(TID.settingsError);
  await logout.click();
  for (let retries = 0; ; retries += 1) {
    await expect(notice.or(error)).toBeVisible({ timeout: 90_000 });
    if ((await notice.count()) > 0) break;
    const text = (await error.innerText()).trim();
    if (!text.includes(vi.errors.SERVICE_UNAVAILABLE) || retries >= BUSY_RETRIES) {
      throw new Error(`Đăng xuất lỗi: ${text}`);
    }
    noteBusyRetry(`đăng xuất: "${text}", bấm lại lần ${retries + 1}`);
    await expect(logout).toBeEnabled();
    await logout.click();
  }
  await expect(notice).toHaveText(vi.notice.LOGGED_OUT);
}

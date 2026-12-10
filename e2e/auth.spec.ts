// E2E tài khoản (P1-37; NT1-07..NT1-12): đăng ký qua modal điều khoản, đăng nhập có/không "ghi nhớ", đăng xuất,
// sai mật khẩu, khoá tạm ở lần thứ 6, quên/đặt lại mật khẩu qua Mailpit, thông báo bảo trì/sự kiện trên màn đăng nhập.
import { expect, test, type BrowserContext, type Cookie } from '@playwright/test';
import { getPublicStatus, getTerms, registerViaApi } from './support/api';
import { isRecord, readString } from './support/json';
import { waitForResetLink } from './support/mailpit';
import { TID } from './support/test-ids';
import {
  apiErrorCode,
  expectCharacterList,
  APP_READY_TIMEOUT_MS,
  gotoLogin,
  loginViaUi,
  logoutViaUi,
  openApp,
  reloadApp,
  signInWithCharacters,
  submitLogin,
  waitForApi,
} from './support/ui';
import { characterName, newAccount } from './support/unique';
import { viPatternForCode } from './support/vi-text';

const REFRESH_COOKIE = 'dw_rt'; // PROTOCOL.md mục 10.4
const REMEMBER_MAX_AGE_SEC = 30 * 86_400; // REFRESH_TTL_REMEMBER_DAYS mặc định (D-12)

async function refreshCookie(context: BrowserContext): Promise<Cookie | undefined> {
  return (await context.cookies()).find((c) => c.name === REFRESH_COOKIE);
}

/**
 * Thuộc tính mong đợi của cookie `dw_rt` trong kho cookie của trình duyệt. Bản WebKit của Playwright trên Windows không
 * lưu SameSite (cookie nào cũng báo 'None', A-176), nên ở đó bỏ SameSite khỏi phép so khớp. Header Set-Cookie của server
 * vẫn được kiểm SameSite=Strict trên mọi trình duyệt ở test đăng ký; chuỗi cookie đầy đủ kiểm ở test integration.
 */
function refreshCookieShape(browserName: string, attrs: Partial<Cookie>): Partial<Cookie> {
  const jarKeepsSameSite = !(browserName === 'webkit' && process.platform === 'win32');
  return jarKeepsSameSite ? { ...attrs, sameSite: 'Strict' } : attrs;
}

/** Dòng chữ đầu tiên của markdown, bỏ ký hiệu tiêu đề/danh sách/nhấn mạnh (để tìm trong modal đã render). */
function firstLineText(markdown: string): string {
  const line = markdown.split('\n').find((l) => l.trim() !== '') ?? '';
  return line
    .replace(/^[\s#>*-]+/, '')
    .replace(/[*_`]/g, '')
    .trim();
}

test.describe('Tài khoản', () => {
  test('đăng ký qua modal điều khoản rồi vào thẳng màn tạo nhân vật', async ({ page, request, browserName }) => {
    const account = newAccount();
    const terms = await getTerms(request);
    await gotoLogin(page);
    await page.getByTestId(TID.loginToRegister).click();
    await page.getByTestId(TID.registerUsername).fill(account.username);
    await page.getByTestId(TID.registerEmail).fill(account.email);
    await page.getByTestId(TID.registerPassword).fill(account.password);
    await expect(page.getByTestId(TID.registerTerms)).not.toBeChecked();

    // Modal hiện nội dung GET /api/public/terms (NT1-12); "Tôi đồng ý" tick ô điều khoản rồi đóng modal
    await page.getByTestId(TID.registerViewTerms).click();
    const modal = page.getByTestId(TID.termsModal);
    await expect(modal).toBeVisible();
    await expect(modal.getByTestId(TID.termsContent)).toContainText(firstLineText(terms.contentMarkdown));
    await modal.getByTestId(TID.termsAccept).click();
    await expect(modal).toBeHidden();
    await expect(page.getByTestId(TID.registerTerms)).toBeChecked();

    const pending = waitForApi(page, 'POST', '/api/auth/register');
    await page.getByTestId(TID.registerSubmit).click();
    const response = await pending;
    expect(response.status(), `đăng ký: ${await apiErrorCode(response)}`).toBe(201);
    // Cookie phiên do server đặt (PROTOCOL.md mục 10.4): kiểm trên header, không phụ thuộc kho cookie của trình duyệt
    const setCookie = (await response.headerValue('set-cookie')) ?? '';
    expect(setCookie).toMatch(new RegExp(`^${REFRESH_COOKIE}=[^;]+;`));
    expect(setCookie).toMatch(/;\s*SameSite=Strict(;|$)/);
    expect(setCookie).not.toMatch(/Max-Age/i);
    const sent: unknown = response.request().postDataJSON();
    expect(sent).toMatchObject({ username: account.username, acceptTerms: true, termsVersion: terms.version });
    const body: unknown = await response.json();
    const accessToken = readString(body, 'accessToken');

    // Đăng ký xong là đăng nhập luôn; tài khoản mới chưa có nhân vật → màn tạo nhân vật (MASTER_SPEC Phần 4)
    await expect(page.getByTestId(TID.charCreateName)).toBeVisible();
    expect(await refreshCookie(page.context())).toMatchObject(
      refreshCookieShape(browserName, { httpOnly: true, expires: -1 }),
    );
    // Access token chỉ nằm trong RAM của tab (A-48, NT1-10)
    const storage = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
    expect(storage).not.toContain(accessToken);
  });

  test('đăng nhập không ghi nhớ, đăng xuất, đăng nhập có ghi nhớ rồi mở lại trình duyệt', async ({
    page,
    request,
    browser,
    baseURL,
    browserName,
  }) => {
    // 5 lần tải trang ở 3 context trình duyệt: chạy song song với các spec khác mất 36–48 s trên máy dev, sát ngưỡng
    // 60 s chung, máy bận thì vượt. Kịch bản dài thật chứ không chập chờn: nới thời gian (×3), không chạy lại.
    test.slow();
    const base = baseURL !== undefined ? { baseURL } : {};
    const { account } = await signInWithCharacters(page, request, [characterName('Rem')], false);

    // Không ghi nhớ → cookie phiên (D-12); "mở lại trình duyệt" (chỉ giữ cookie bền) → về màn đăng nhập
    const sessionCookie = await refreshCookie(page.context());
    expect(sessionCookie).toMatchObject(
      refreshCookieShape(browserName, { httpOnly: true, path: '/api/auth', expires: -1 }),
    );
    const sessionState = await page.context().storageState();
    const restarted = await browser.newContext({
      ...base,
      storageState: { cookies: sessionState.cookies.filter((c) => c.expires > 0), origins: sessionState.origins },
    });
    const restartedPage = await restarted.newPage();
    await openApp(restartedPage);
    await expect(restartedPage.getByTestId(TID.loginUsername)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });
    await restarted.close();

    // Đăng xuất (D-30): xoá cookie, tải lại không còn phiên
    await logoutViaUi(page);
    expect(await refreshCookie(page.context())).toBeUndefined();
    await reloadApp(page);
    await expect(page.getByTestId(TID.loginUsername)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });

    // Có ghi nhớ → cookie bền Max-Age 30 ngày (NT1-10)
    await loginViaUi(page, account, true);
    await expectCharacterList(page, 1);
    const remembered = await refreshCookie(page.context());
    expect(remembered).toMatchObject(refreshCookieShape(browserName, { httpOnly: true, path: '/api/auth' }));
    const remainingSec = (remembered?.expires ?? 0) - Date.now() / 1000;
    expect(remainingSec).toBeGreaterThan(REMEMBER_MAX_AGE_SEC - 300);
    expect(remainingSec).toBeLessThanOrEqual(REMEMBER_MAX_AGE_SEC + 5);

    // Tải lại trang: Boot refresh im lặng → thẳng màn chọn nhân vật
    await reloadApp(page);
    await expectCharacterList(page, 1);

    // Đóng rồi mở lại trình duyệt: chỉ cookie bền còn lại, vẫn đăng nhập. Đóng tab cũ trước để nó không xoay
    // token nữa (trình lại token cũ bị coi là dùng lại, D-43).
    const state = await page.context().storageState();
    await page.close();
    const reopened = await browser.newContext({
      ...base,
      storageState: { cookies: state.cookies.filter((c) => c.expires > 0), origins: state.origins },
    });
    const reopenedPage = await reopened.newPage();
    await openApp(reopenedPage);
    await expectCharacterList(reopenedPage, 1);
    await reopened.close();
  });

  test('sai mật khẩu và tài khoản không tồn tại nhận cùng thông báo chung', async ({ page, request }) => {
    const account = newAccount();
    await registerViaApi(request, account);
    await gotoLogin(page);

    const wrong = await submitLogin(page, account.username, `${account.password}x`);
    expect(wrong.status()).toBe(401);
    expect(await apiErrorCode(wrong)).toBe('INVALID_CREDENTIALS');
    const error = page.getByTestId(TID.loginError);
    await expect(error).toContainText(viPatternForCode('INVALID_CREDENTIALS'));
    await expect(error).toContainText('Sai tài khoản hoặc mật khẩu'); // D-13, MASTER_SPEC Phần 3
    const shown = await error.innerText();

    const ghost = await submitLogin(page, newAccount().username, account.password);
    expect(ghost.status()).toBe(401);
    expect(await apiErrorCode(ghost)).toBe('INVALID_CREDENTIALS');
    await expect(error).toHaveText(shown);
    await expect(page.getByTestId(TID.loginSubmit)).toBeVisible();
  });

  test('sai mật khẩu 5 lần thì lần thứ 6 bị khoá tạm, kể cả mật khẩu đúng', async ({ page, request }) => {
    const account = newAccount();
    await registerViaApi(request, account);
    await gotoLogin(page);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await submitLogin(page, account.username, `${account.password}x`, { submit: 'enter' });
      expect(await apiErrorCode(response), `lần sai thứ ${attempt}`).toBe('INVALID_CREDENTIALS');
    }

    const locked = await submitLogin(page, account.username, account.password, { submit: 'enter' });
    expect(locked.status()).toBe(429);
    expect(await apiErrorCode(locked)).toBe('TOO_MANY_ATTEMPTS');
    expect(locked.headers()['retry-after']).toMatch(/^\d+$/);
    const error = page.getByTestId(TID.loginError);
    await expect(error).toContainText(viPatternForCode('TOO_MANY_ATTEMPTS'));
    await expect(error).toContainText('Thử lại sau ít phút'); // D-13
  });

  test('quên mật khẩu → link trong Mailpit → đặt lại → đăng nhập bằng mật khẩu mới', async ({
    page,
    request,
    baseURL,
  }) => {
    const account = newAccount();
    await registerViaApi(request, account);
    await gotoLogin(page);
    await page.getByTestId(TID.loginToForgot).click();
    await page.getByTestId(TID.forgotEmail).fill(account.email);
    const forgot = waitForApi(page, 'POST', '/api/auth/forgot-password');
    await page.getByTestId(TID.forgotSubmit).click();
    expect((await forgot).status()).toBe(200);
    // Đã gửi yêu cầu → về màn đăng nhập kèm thông báo (ARCHITECTURE.md mục 6.2)
    await expect(page.getByTestId(TID.loginNotice)).toBeVisible();

    // Mail chứa `${PUBLIC_APP_URL}/reset-password?token=<43 ký tự>` (NT1-11); webServer đặt PUBLIC_APP_URL = baseURL
    const link = await waitForResetLink(account.email);
    expect(link.startsWith(`${baseURL ?? ''}/reset-password?token=`), link).toBe(true);
    await openApp(page, link);
    await expect(page.getByTestId(TID.resetPassword)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });
    // Xoá token khỏi URL ngay sau khi đọc (PROTOCOL.md mục 11.5); token chỉ còn trong RAM của màn đặt lại
    await expect.poll(() => page.url()).not.toContain('token=');

    const newPassword = `${account.password}-new`;
    await page.getByTestId(TID.resetPassword).fill(newPassword);
    const reset = waitForApi(page, 'POST', '/api/auth/reset-password');
    await page.getByTestId(TID.resetSubmit).click();
    const resetResponse = await reset;
    expect(resetResponse.status(), `đặt lại: ${await apiErrorCode(resetResponse)}`).toBe(200);
    await expect(page.getByTestId(TID.loginUsername)).toBeVisible();
    await expect(page.getByTestId(TID.loginNotice)).toBeVisible();

    const old = await submitLogin(page, account.username, account.password);
    expect(await apiErrorCode(old)).toBe('INVALID_CREDENTIALS');
    await loginViaUi(page, { ...account, password: newPassword });
    await expect(page.getByTestId(TID.charCreateName)).toBeVisible();
  });
});

test.describe('Thông báo trên màn đăng nhập', () => {
  test('hiện các thông báo đang bật từ GET /api/public/status', async ({ page, request }) => {
    const status = await getPublicStatus(request);
    expect(status.cacheControl).toContain('no-store');
    expect(status.maintenanceActive).toBe(false); // webServer đặt MAINTENANCE_MODE=false
    // Seed DATABASE.md mục 11.2: 1 MAINTENANCE + 1 EVENT đang bật, EVENT đã tắt không được trả về
    expect(status.announcements.map((a) => a.kind).sort()).toEqual(['EVENT', 'MAINTENANCE']);

    await gotoLogin(page);
    for (const announcement of status.announcements) {
      await expect(page.getByText(announcement.title).first()).toBeVisible();
    }
  });

  test('bảo trì đang bật thì khung system-notice hiện thông điệp bảo trì', async ({ page }) => {
    // Server e2e không bật MAINTENANCE_MODE (cần restart, D-31); chỉ giả lập phản hồi status để kiểm phần hiển thị.
    const message = 'Kiểm thử E2E: máy chủ đang bảo trì';
    await page.route('**/api/public/status', async (route) => {
      const response = await route.fetch();
      const body: unknown = await response.json();
      if (!isRecord(body)) throw new Error('GET /api/public/status không trả object');
      await route.fulfill({
        response,
        json: { ...body, maintenance: { active: true, message, startsAt: null, endsAt: null } },
      });
    });
    await gotoLogin(page);
    await expect(page.getByTestId(TID.systemNotice)).toContainText(message);
  });
});

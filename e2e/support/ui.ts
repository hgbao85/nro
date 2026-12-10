// Thao tác UI dùng chung cho các spec: chờ phản hồi REST, đăng nhập/đăng xuất, đọc canvas xem trước.
import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
  type Request,
  type Response,
} from '@playwright/test';
import { createCharacterViaApi, registerViaApi, type CreatedCharacter } from './api';
import { noteBusyRetry } from './busy';
import { errorCodeOf } from './json';
import { TID } from './test-ids';
import { newAccount, type TestAccount } from './unique';

/** Hạn chờ phản hồi REST trên máy bận: server bị bỏ đói CPU có lúc trả lời đăng nhập sau hơn 30 s (QA-P1-12). */
const API_RESPONSE_TIMEOUT_MS = 90_000;

/** Promise phản hồi kế tiếp của `method path` (đặt trước thao tác gây ra request). */
export function waitForApi(page: Page, method: string, path: string): Promise<Response> {
  return page.waitForResponse((r) => r.request().method() === method && new URL(r.url()).pathname === path, {
    timeout: API_RESPONSE_TIMEOUT_MS,
  });
}

/** `error.code` của phản hồi lỗi REST, `null` nếu không phải phong bì lỗi. */
export async function apiErrorCode(response: Response): Promise<string | null> {
  // Phản hồi thành công không mang phong bì lỗi; WebKit không giữ body của 204 nên đọc body sẽ ném lỗi.
  if (response.status() < 400) return null;
  const text = await response.text();
  return text === '' ? null : errorCodeOf(JSON.parse(text) as unknown);
}

/** Hạn chờ màn đầu tiên của app hiện ra sau khi mở/tải lại trang trên máy bận 100 % CPU (QA-P1-12). */
export const APP_READY_TIMEOUT_MS = 120_000;
/** Hạn mỗi lần điều hướng tới khi trình duyệt nhận tài liệu mới (`commit`). */
const NAVIGATION_COMMIT_TIMEOUT_MS = 180_000;
/** Số lần điều hướng lại sau khi hết hạn. */
const NAVIGATION_RETRIES = 1;

/** Lần điều hướng sau bị huỷ vì lần trước vừa tới đích (Firefox `NS_BINDING_ABORTED`, Chromium `net::ERR_ABORTED`). */
function abortedByEarlierNavigation(error: unknown): boolean {
  return (
    error instanceof Error &&
    /NS_BINDING_ABORTED|net::ERR_ABORTED|interrupted by another navigation/.test(error.message)
  );
}

/**
 * Điều hướng là bước chuẩn bị (mở app), không phải hành vi đang kiểm: chỉ chờ trình duyệt nhận tài liệu mới
 * (`commit`), không chờ sự kiện `load` (phép kiểm là phần tử của màn kế tiếp hiện ra, chờ bằng `APP_READY_TIMEOUT_MS`).
 * Trên máy bị bỏ đói CPU, dỡ trang đang chơi game hoặc mở trang mới có lúc quá 90 s (QA-P1-12, A-349): hạn mỗi lần là
 * `NAVIGATION_COMMIT_TIMEOUT_MS`, hết hạn thì điều hướng lại `NAVIGATION_RETRIES` lần (chú thích `busy-retry`); lần
 * điều hướng lại bị huỷ vì lần trước vừa tới đích thì coi như đã tới. Lỗi khác ném ngay.
 */
async function navigate(what: string, go: () => Promise<unknown>): Promise<void> {
  for (let retries = 0; ; retries += 1) {
    try {
      await go();
      return;
    } catch (error) {
      if (retries > 0 && abortedByEarlierNavigation(error)) {
        noteBusyRetry(`${what}: lần điều hướng trước đã tới đích`);
        return;
      }
      if (!(error instanceof Error && error.name === 'TimeoutError') || retries >= NAVIGATION_RETRIES) throw error;
      noteBusyRetry(
        `${what}: chưa nhận tài liệu sau ${NAVIGATION_COMMIT_TIMEOUT_MS} ms, điều hướng lại lần ${retries + 1}`,
      );
    }
  }
}

/** Mở `path` của app (xem `navigate`). */
export async function openApp(page: Page, path = '/'): Promise<void> {
  await navigate(`mở ${path}`, () => page.goto(path, { waitUntil: 'commit', timeout: NAVIGATION_COMMIT_TIMEOUT_MS }));
}

/** Tải lại trang, cùng cách chờ với `openApp`. */
export async function reloadApp(page: Page): Promise<void> {
  await navigate('tải lại trang', () => page.reload({ waitUntil: 'commit', timeout: NAVIGATION_COMMIT_TIMEOUT_MS }));
}

export async function gotoLogin(page: Page): Promise<void> {
  await openApp(page);
  await expect(page.getByTestId(TID.loginUsername)).toBeVisible({ timeout: APP_READY_TIMEOUT_MS });
}

/**
 * Cách gửi form đăng nhập: `click` bấm nút `login-submit`; `enter` nhấn Enter trong ô mật khẩu (gửi ngầm định của
 * `<form>`, cùng handler). Bước chuẩn bị dùng `enter`: thao tác chuột chờ nút "đứng yên qua hai frame", mà WebKit của
 * Playwright trên Windows bị bỏ đói CPU có lúc hơn 60 s không chạy requestAnimationFrame (QA-P1-12, A-350).
 */
export type LoginSubmit = 'click' | 'enter';

async function sendLoginForm(page: Page, submit: LoginSubmit): Promise<void> {
  if (submit === 'click') await page.getByTestId(TID.loginSubmit).click();
  else await page.getByTestId(TID.loginPassword).press('Enter');
}

/** Điền form đăng nhập và gửi; trả phản hồi của `POST /api/auth/login`. */
export async function submitLogin(
  page: Page,
  login: string,
  password: string,
  options: { remember?: boolean; submit?: LoginSubmit } = {},
): Promise<Response> {
  await page.getByTestId(TID.loginUsername).fill(login);
  await page.getByTestId(TID.loginPassword).fill(password);
  await page.getByTestId(TID.loginRemember).setChecked(options.remember ?? false);
  const response = waitForApi(page, 'POST', '/api/auth/login');
  await sendLoginForm(page, options.submit ?? 'click');
  return response;
}

/**
 * Kết quả của request kế tiếp `method path`: phản hồi, hoặc `null` khi request thất bại (client tự huỷ sau
 * REQUEST_TIMEOUT_MS 15 s vì server bị bỏ đói CPU trả lời chậm hơn). Đặt trước thao tác gây ra request.
 */
function waitForApiOutcome(page: Page, method: string, path: string): Promise<Response | null> {
  return new Promise((resolve, reject) => {
    const match = (r: Request): boolean => r.method() === method && new URL(r.url()).pathname === path;
    const onResponse = (res: Response): void => {
      if (!match(res.request())) return;
      cleanup();
      resolve(res);
    };
    const onFailed = (req: Request): void => {
      if (!match(req)) return;
      cleanup();
      resolve(null);
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Không có phản hồi ${method} ${path} trong ${API_RESPONSE_TIMEOUT_MS} ms`));
    }, API_RESPONSE_TIMEOUT_MS);
    const cleanup = (): void => {
      clearTimeout(timer);
      page.off('response', onResponse);
      page.off('requestfailed', onFailed);
    };
    page.on('response', onResponse);
    page.on('requestfailed', onFailed);
  });
}

/**
 * Đăng nhập qua UI làm bước chuẩn bị (gửi form bằng Enter, xem `LoginSubmit`): server trả 503 (máy bận, giao dịch quá
 * hạn chờ) hoặc client tự huỷ request vì quá 15 s thì gửi lại form tối đa 3 lần (người dùng thật cũng bấm lại) và ghi
 * chú thích `busy-retry`; mọi mã khác trả về ngay để test thấy lỗi thật.
 */
export async function loginViaUi(page: Page, account: TestAccount, remember = false): Promise<void> {
  let response: Response | null = null;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await page.getByTestId(TID.loginUsername).fill(account.username);
    await page.getByTestId(TID.loginPassword).fill(account.password);
    await page.getByTestId(TID.loginRemember).setChecked(remember);
    const outcome = waitForApiOutcome(page, 'POST', '/api/auth/login');
    await sendLoginForm(page, 'enter');
    response = await outcome;
    if (response !== null && response.status() !== 503) break;
    const what = response === null ? 'request bị huỷ' : 'HTTP 503';
    test.info().annotations.push({ type: 'busy-retry', description: `đăng nhập: ${what}, thử lại lần ${attempt}` });
    await page.waitForTimeout(2_000 * attempt); // lùi trước khi gửi lại, như người dùng chờ rồi bấm lại
    await expect(page.getByTestId(TID.loginSubmit)).toBeEnabled({ timeout: API_RESPONSE_TIMEOUT_MS });
  }
  const status = response?.status() ?? 0;
  expect(
    status,
    `đăng nhập ${account.username}: ${response === null ? 'request bị huỷ' : await apiErrorCode(response)}`,
  ).toBe(200);
}

/** Màn chọn nhân vật đang hiện đúng `count` nhân vật. */
export async function expectCharacterList(page: Page, count: number): Promise<void> {
  await expect(page.getByTestId(TID.charListItem)).toHaveCount(count, { timeout: APP_READY_TIMEOUT_MS });
}

/** Tài khoản mới (qua API) có sẵn các nhân vật `names`, rồi đăng nhập qua UI tới màn chọn nhân vật. */
export async function signInWithCharacters(
  page: Page,
  request: APIRequestContext,
  names: readonly string[],
  remember = false,
): Promise<{ account: TestAccount; token: string; characters: CreatedCharacter[] }> {
  const account = newAccount();
  const token = await registerViaApi(request, account);
  const characters: CreatedCharacter[] = [];
  for (const name of names) characters.push(await createCharacterViaApi(request, token, name));
  await gotoLogin(page);
  await loginViaUi(page, account, remember);
  // Chưa có nhân vật thì client chuyển thẳng sang màn tạo nhân vật (MASTER_SPEC.md Phần 4)
  if (names.length > 0) await expectCharacterList(page, names.length);
  else await expect(page.getByTestId(TID.charCreateName)).toBeVisible();
  return { account, token, characters };
}

export async function logoutViaUi(page: Page): Promise<void> {
  const response = waitForApi(page, 'POST', '/api/auth/logout');
  await page.getByTestId(TID.charLogout).click();
  expect((await response).status()).toBe(204);
  await expect(page.getByTestId(TID.loginUsername)).toBeVisible();
}

/** Nút chọn (tộc, giới tính, màu…) đang ở trạng thái chọn: `aria-pressed`/`aria-checked` = true hoặc input checked. */
export async function expectSelected(locator: Locator): Promise<void> {
  await expect
    .poll(() =>
      locator.evaluate(
        (el) =>
          el.getAttribute('aria-pressed') === 'true' ||
          el.getAttribute('aria-checked') === 'true' ||
          (el instanceof HTMLInputElement && el.checked),
      ),
    )
    .toBe(true);
}

/** Ảnh PNG (data URL) của canvas xem trước; phần tử mang testid là `<canvas>` hoặc chứa đúng một `<canvas>`. */
export function previewImage(locator: Locator): Promise<string> {
  return locator.evaluate((el) => {
    const canvas = el instanceof HTMLCanvasElement ? el : el.querySelector('canvas');
    if (canvas === null) throw new Error('Không tìm thấy <canvas> xem trước');
    return canvas.toDataURL('image/png');
  });
}

/** Canvas xem trước có ít nhất một điểm ảnh không trong suốt (đã vẽ nhân vật). */
export function previewHasPixels(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => {
    const source = el instanceof HTMLCanvasElement ? el : el.querySelector('canvas');
    if (source === null || source.width === 0 || source.height === 0) return false;
    const copy = document.createElement('canvas');
    copy.width = source.width;
    copy.height = source.height;
    const ctx = copy.getContext('2d');
    if (ctx === null) return false;
    ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) return true;
    return false;
  });
}

/**
 * Bấm `trigger` rồi chờ ảnh xem trước khác ảnh trước đó (MASTER_SPEC Phần 4.5: preview đổi ngay). Hạn chờ là giới hạn
 * chống treo (A-349): máy bị bỏ đói CPU có lúc vài giây mới vẽ lại canvas.
 */
export async function expectPreviewChangesAfter(preview: Locator, trigger: Locator): Promise<void> {
  const before = await previewImage(preview);
  await trigger.click();
  await expect.poll(() => previewImage(preview), { timeout: 30_000 }).not.toBe(before);
}

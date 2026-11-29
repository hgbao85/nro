// Thao tác UI dùng chung cho các spec: chờ phản hồi REST, đăng nhập/đăng xuất, đọc canvas xem trước.
import { expect, type APIRequestContext, type Locator, type Page, type Response } from '@playwright/test';
import { createCharacterViaApi, registerViaApi, type CreatedCharacter } from './api';
import { errorCodeOf } from './json';
import { TID } from './test-ids';
import { newAccount, type TestAccount } from './unique';

/** Promise phản hồi kế tiếp của `method path` (đặt trước thao tác gây ra request). */
export function waitForApi(page: Page, method: string, path: string): Promise<Response> {
  return page.waitForResponse((r) => r.request().method() === method && new URL(r.url()).pathname === path);
}

/** `error.code` của phản hồi lỗi REST, `null` nếu không phải phong bì lỗi. */
export async function apiErrorCode(response: Response): Promise<string | null> {
  // Phản hồi thành công không mang phong bì lỗi; WebKit không giữ body của 204 nên đọc body sẽ ném lỗi.
  if (response.status() < 400) return null;
  const text = await response.text();
  return text === '' ? null : errorCodeOf(JSON.parse(text) as unknown);
}

export async function gotoLogin(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId(TID.loginUsername)).toBeVisible();
}

/** Điền form đăng nhập và gửi; trả phản hồi của `POST /api/auth/login`. */
export async function submitLogin(page: Page, login: string, password: string, remember = false): Promise<Response> {
  await page.getByTestId(TID.loginUsername).fill(login);
  await page.getByTestId(TID.loginPassword).fill(password);
  await page.getByTestId(TID.loginRemember).setChecked(remember);
  const response = waitForApi(page, 'POST', '/api/auth/login');
  await page.getByTestId(TID.loginSubmit).click();
  return response;
}

export async function loginViaUi(page: Page, account: TestAccount, remember = false): Promise<void> {
  const response = await submitLogin(page, account.username, account.password, remember);
  expect(response.status(), `đăng nhập ${account.username}: ${await apiErrorCode(response)}`).toBe(200);
}

/** Màn chọn nhân vật đang hiện đúng `count` nhân vật. */
export async function expectCharacterList(page: Page, count: number): Promise<void> {
  await expect(page.getByTestId(TID.charListItem)).toHaveCount(count);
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

/** Bấm `trigger` rồi chờ ảnh xem trước khác ảnh trước đó (MASTER_SPEC Phần 4.5: preview đổi ngay). */
export async function expectPreviewChangesAfter(preview: Locator, trigger: Locator): Promise<void> {
  const before = await previewImage(preview);
  await trigger.click();
  await expect.poll(() => previewImage(preview), { timeout: 2_000 }).not.toBe(before);
}

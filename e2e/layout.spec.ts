// E2E bố cục màn ngang thấp của điện thoại (740×360, A-161): form đăng nhập nằm trọn trong màn hình đầu tiên, đổi màn
// thì cuộn về đầu trang. Kiểm bản client trước khi đăng nhập (PROTOCOL.md mục 2.3, 13 bước 2): bản thấp hơn
// `minClientVersion` → tự tải lại đúng một lần, rồi báo cho người chơi tự tải lại.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { isRecord } from './support/json';
import { TID } from './support/test-ids';
import { gotoLogin, logoutViaUi, signInWithCharacters } from './support/ui';
import { characterName } from './support/unique';

const LOW_LANDSCAPE = { width: 740, height: 360 };
const VERSION_RELOAD_FLAG = 'dw:reloaded-for-version';

async function expectInViewport(locator: Locator): Promise<void> {
  const box = await locator.boundingBox();
  expect(box, 'phần tử phải đang hiển thị').not.toBeNull();
  if (box === null) return;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(LOW_LANDSCAPE.height);
}

const scrollTop = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);

test.describe('Màn ngang thấp 740×360', () => {
  test.use({ viewport: LOW_LANDSCAPE });

  test('form đăng nhập, tới hết nút gửi, nằm trong màn hình đầu tiên', async ({ page }) => {
    await gotoLogin(page);
    expect(await scrollTop(page)).toBe(0);
    for (const id of [TID.loginUsername, TID.loginPassword, TID.loginRemember, TID.loginSubmit]) {
      await expectInViewport(page.getByTestId(id));
    }
  });

  test('đổi màn thì cuộn về đầu trang: đăng xuất thấy ngay thông báo, đăng ký mở từ ô đầu tiên', async ({
    page,
    request,
  }) => {
    await signInWithCharacters(page, request, [characterName('Lay')]);
    await page.getByTestId(TID.charLogout).scrollIntoViewIfNeeded();
    await logoutViaUi(page);
    expect(await scrollTop(page)).toBe(0);
    await expectInViewport(page.getByTestId(TID.loginNotice));
    await expectInViewport(page.getByTestId(TID.loginUsername));

    await page.getByTestId(TID.loginToRegister).scrollIntoViewIfNeeded();
    await page.getByTestId(TID.loginToRegister).click();
    await expect(page.getByTestId(TID.registerUsername)).toBeVisible();
    expect(await scrollTop(page)).toBe(0);
    await expectInViewport(page.getByTestId(TID.registerUsername));
  });
});

test.describe('Hình nền màn ngoài game', () => {
  test('hai lớp parallax sinh trong Web Worker hiện dưới dạng ảnh blob, form đăng nhập dùng được ngay', async ({
    page,
  }) => {
    // Worker chạy cùng bộ sinh trong cùng engine JS: không nhanh hơn, chỉ không chặn luồng chính. Bản WebKit của
    // Playwright trên Windows sinh mất tới khoảng 16 s (A-188), nên chờ ảnh lâu hơn ngưỡng expect chung.
    test.slow();
    await gotoLogin(page); // Boot không chờ việc sinh ảnh
    const backdrop = page.getByTestId(TID.worldBackdrop);
    for (const layer of ['far', 'near']) {
      await expect(backdrop.locator(`.dw-backdrop-layer-${layer}`)).toHaveCSS('background-image', /url\("?blob:/, {
        timeout: 60_000,
      });
    }
  });
});

test.describe('Kiểm bản client trước khi đăng nhập', () => {
  test('minClientVersion cao hơn bản client → tự tải lại đúng 1 lần, rồi hiện nút tải lại; không gọi refresh', async ({
    page,
  }) => {
    await page.route('**/api/public/status', async (route) => {
      const response = await route.fetch();
      const body: unknown = await response.json();
      if (!isRecord(body)) throw new Error('GET /api/public/status không trả object');
      await route.fulfill({ response, json: { ...body, minClientVersion: '999.0.0' } });
    });
    let refreshCalls = 0;
    page.on('request', (r) => {
      if (new URL(r.url()).pathname === '/api/auth/refresh') refreshCalls += 1;
    });
    let loads = 0;
    page.on('load', () => {
      loads += 1;
    });

    await page.goto('/');
    await expect(page.getByTestId(TID.bootReload)).toBeVisible();
    await expect(page.getByTestId(TID.bootNewVersion)).toBeVisible();
    expect(loads).toBe(2); // lần mở trang + đúng một lần tự tải lại
    expect(refreshCalls).toBe(0);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), VERSION_RELOAD_FLAG)).toBe('boot'); // A-183

    // Bản mới đã có (server hạ minClientVersion): người chơi bấm tải lại → vào được, cờ chống vòng lặp được xoá.
    await page.unroute('**/api/public/status');
    await page.getByTestId(TID.bootReload).click();
    await expect(page.getByTestId(TID.loginUsername)).toBeVisible();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), VERSION_RELOAD_FLAG)).toBeNull();
  });
});

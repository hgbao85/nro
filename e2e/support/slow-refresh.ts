// Refresh chậm hoặc mất phản hồi khi nối lại (QA-P1-14; D-43; PROTOCOL.md mục 2.4, 10.5) cho e2e/reconnect.spec.ts.
// - `delayRefresh(page, ms)`: giữ mỗi POST /api/auth/refresh của trang `ms` rồi mới cho đi tới server
//   (`route.continue`): trình duyệt nhận phản hồi thật, kể cả Set-Cookie, sau hơn `ms`. Client cũ huỷ request ở 15 s
//   (`REQUEST_TIMEOUT_MS`) rồi gửi lại: thấy được qua `requestfailed` và lần gọi thứ hai.
// - `loseFirstRefreshResponse(page, request, ms)`: POST đầu tiên được server xử lý NGAY (xoay token) qua một
//   APIRequestContext riêng mang cookie `dw_rt` hiện tại của trang và `Origin` của trang; kho cookie của trình duyệt
//   không nhận cookie mới (như phản hồi bị mất trên đường). Giữ `ms` rồi cắt kết nối của trình duyệt
//   (`connectionreset`, lỗi mạng thật). Các POST sau đi thẳng tới server.
// Mọi số đếm theo sự kiện `request`/`requestfailed` của trang; `firstReleasedPageT` là performance.now() của trang
// ngay trước lúc cho request đi (so với bộ ghi trong trang, support/page-watch.ts).
import { createRequire } from 'node:module';
import type { APIRequestContext, Page, Route } from '@playwright/test';

const sharedAuth = createRequire(import.meta.url)(
  '../../packages/shared/src/constants/auth',
) as typeof import('../../packages/shared/src/constants/auth');

export const REFRESH_URL_PATTERN = '**/api/auth/refresh';
const REFRESH_PATH = '/api/auth/refresh';

export interface RefreshWatch {
  /** Số POST refresh trang đã gửi. */
  calls(): number;
  /** Số POST refresh bị huỷ hoặc lỗi mạng ở trình duyệt (`requestfailed`), kèm `errorText`. */
  failed(): readonly string[];
  /** Mọi đường dẫn trang đã gọi (để kiểm không có /api/auth/logout). */
  paths(): readonly string[];
}

function watchRefresh(page: Page): RefreshWatch {
  const paths: string[] = [];
  const failed: string[] = [];
  page.on('request', (r) => paths.push(new URL(r.url()).pathname));
  page.on('requestfailed', (r) => {
    if (new URL(r.url()).pathname === REFRESH_PATH) failed.push(r.failure()?.errorText ?? '');
  });
  return {
    calls: () => paths.filter((p) => p === REFRESH_PATH).length,
    failed: () => failed,
    paths: () => paths,
  };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const pageNow = (page: Page) => page.evaluate(() => performance.now());

export interface DelayedRefresh extends RefreshWatch {
  /** performance.now() của trang ngay trước lần cho đi đầu tiên; null khi chưa có. */
  firstReleasedPageT(): number | null;
  /** Lỗi khi cho request đi (trang đã huỷ nó). */
  releaseErrors(): readonly string[];
  stop(): Promise<void>;
}

export async function delayRefresh(page: Page, delayMs: number): Promise<DelayedRefresh> {
  const watch = watchRefresh(page);
  let releasedT: number | null = null;
  const errors: string[] = [];
  const handler = async (route: Route): Promise<void> => {
    await sleep(delayMs);
    try {
      const t = await pageNow(page);
      releasedT ??= t;
      await route.continue();
    } catch (err) {
      errors.push(String(err));
    }
  };
  await page.route(REFRESH_URL_PATTERN, handler);
  return {
    ...watch,
    firstReleasedPageT: () => releasedT,
    releaseErrors: () => errors,
    stop: () => page.unroute(REFRESH_URL_PATTERN, handler),
  };
}

export interface LostRefresh extends RefreshWatch {
  /** Mã HTTP server trả cho lần xoay ngầm (200 = đã xoay token). */
  rotatedStatus(): number | null;
  stop(): Promise<void>;
}

export async function loseFirstRefreshResponse(
  page: Page,
  request: APIRequestContext,
  delayMs: number,
): Promise<LostRefresh> {
  const watch = watchRefresh(page);
  let rotated: number | null = null;
  let seen = 0;
  const handler = async (route: Route): Promise<void> => {
    seen += 1;
    if (seen > 1) {
      await route.continue();
      return;
    }
    const cookie = (await page.context().cookies()).find((c) => c.name === sharedAuth.REFRESH_COOKIE_NAME);
    const url = new URL(route.request().url());
    const res = await request.post(url.toString(), {
      headers: { cookie: `${sharedAuth.REFRESH_COOKIE_NAME}=${cookie?.value ?? ''}`, origin: url.origin },
      failOnStatusCode: false,
    });
    rotated = res.status();
    await sleep(delayMs);
    await route.abort('connectionreset');
  };
  await page.route(REFRESH_URL_PATTERN, handler);
  return { ...watch, rotatedStatus: () => rotated, stop: () => page.unroute(REFRESH_URL_PATTERN, handler) };
}

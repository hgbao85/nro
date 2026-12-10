// Phần chạy TRONG TRANG của ws-control (A-314; QA-P1-12): thao tác trên socket /game của trang (đóng, chèn frame vào
// trang, gửi frame thô tới server), chờ socket mở, và đánh dấu URL của socket mới để chỉ kết nối đó đi qua route thật.
import type { Page } from '@playwright/test';
import { PAGE_SOCKETS_KEY } from './page-socket-log';
import { WAIT } from './sla';

/** Tham số đánh dấu gắn vào URL socket `/socket.io/` mới khi cờ bật; route thật chỉ khớp URL có tham số này. */
const ROUTE_PARAM = 'e2e-route';
export const ROUTED_SOCKET_IO = /\/socket\.io\/.*[?&]e2e-route=1/;
/** Cờ trên `window`: `true` thì socket `/socket.io/` mới mang tham số `e2e-route=1` (đi qua route). */
const ROUTE_FLAG_KEY = '__e2eRouteNextSocket';

/** Trong trang: số socket /game đang mở (hoặc cả đang nối) và thao tác trên chúng. */
export function pageSockets(
  page: Page,
  action: 'close' | 'inject-page' | 'inject-server',
  frame = '',
  times = 1,
): Promise<{ t: number; n: number }> {
  return page.evaluate(
    ({ key, action: act, frame: data, times: k }) => {
      const list = ((window as unknown as Record<string, unknown>)[key] as WebSocket[] | undefined) ?? [];
      const t = performance.now();
      let n = 0;
      for (const s of list) {
        if (!s.url.includes('/socket.io/')) continue;
        if (act === 'close') {
          if (s.readyState !== 0 && s.readyState !== 1) continue; // CONNECTING hoặc OPEN
          s.close();
        } else {
          if (s.readyState !== 1) continue;
          for (let i = 0; i < k; i += 1) {
            if (act === 'inject-page') s.dispatchEvent(new MessageEvent('message', { data }));
            else s.send(data);
          }
        }
        n += 1;
      }
      return { t, n };
    },
    { key: PAGE_SOCKETS_KEY, action, frame, times },
  );
}

/**
 * Init script: bọc hàm dựng `WebSocket` (lớp giả của Playwright) để gắn tham số đánh dấu vào URL socket `/socket.io/`
 * mới khi cờ `ROUTE_FLAG_KEY` bật (server bỏ qua tham số lạ). Cài sau `routeWebSocket` và trước Socket.IO (Socket.IO giữ
 * hàm dựng lúc nạp).
 */
export async function installRouteMark(page: Page): Promise<void> {
  await page.addInitScript(
    ({ flag, param }: { flag: string; param: string }) => {
      const w = window as unknown as Record<string, unknown>;
      const Base = window.WebSocket;
      class MarkedWebSocket extends Base {
        constructor(url: string | URL, protocols?: string | string[]) {
          let target = url;
          if (w[flag] === true && String(url).includes('/socket.io/')) {
            const u = new URL(String(url), location.href);
            u.searchParams.set(param, '1');
            target = u.toString();
          }
          super(target, protocols);
        }
      }
      window.WebSocket = MarkedWebSocket;
    },
    { flag: ROUTE_FLAG_KEY, param: ROUTE_PARAM },
  );
}

/** Bật/tắt cờ đánh dấu trong trang (trang đã đóng thì bỏ qua). */
export async function setRouteFlag(page: Page, on: boolean): Promise<void> {
  await page
    .evaluate(
      ({ key, value }) => {
        (window as unknown as Record<string, unknown>)[key] = value;
      },
      { key: ROUTE_FLAG_KEY, value: on },
    )
    .catch(() => undefined);
}

/** Chờ (trong trang) tới khi có socket /game đang mở: máy bận có lúc trang vừa mất kết nối và đang nối lại. */
export async function waitOpenSocket(page: Page): Promise<void> {
  await page.waitForFunction(
    (key) =>
      (((window as unknown as Record<string, unknown>)[key] as WebSocket[] | undefined) ?? []).some(
        (s) => s.url.includes('/socket.io/') && s.readyState === 1,
      ),
    PAGE_SOCKETS_KEY,
    { polling: 'raf', timeout: WAIT.stateMs },
  );
}

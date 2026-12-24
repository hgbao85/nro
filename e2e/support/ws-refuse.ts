// Chế độ từ chối kết nối của ws-control (QA-P1-16, NT1-30 cắt mạng thật): như proxy cắt mạng của QA
// (qa/tools/cut-proxy.mjs đóng ngay socket của mọi kết nối mới trong lúc cắt), mỗi lần thử của trang hỏng NGAY trên cả
// hai transport, server không bao giờ thấy:
// - WebSocket `/socket.io/` tạo trong lúc từ chối mang tham số `e2e-route=1&e2e-refuse=1`: route của ws-control đóng nó
//   trước khi nối tới server (`WebSocketRoute.close`). Lớp giả của Playwright chỉ phát `close`, còn trình duyệt thật
//   phát `error` rồi `close` 1006. engine.io chỉ chuyển sang long-polling (`tryAllTransports`) khi có `error`; `close`
//   lúc đang mở thì Manager chờ tới hết hạn mở engine (3 s ở lần theo mốc) như lần thử treo. Vì vậy init script phát
//   `error` ngay trước `close` của socket bị từ chối chưa từng mở, đúng thứ tự của trình duyệt thật.
// - XHR long-polling `/socket.io/` mở trong lúc từ chối mang `e2e-refuse=1`: `page.route` của ws-control huỷ
//   `connectionrefused` → engine.io báo lỗi → `connect_error` không có `data` → lịch D-55 hẹn lần kế.
// Quyết định từ chối nằm TRONG TRANG, theo đồng hồ trang, lúc tạo socket / mở XHR: hết từ chối đúng mốc `until` mà không
// phụ thuộc độ trễ giữa Playwright và trang khi máy bận, và hai phía (trang, route) luôn cùng một quyết định. Mỗi lần
// tạo WebSocket `/socket.io/` (bị từ chối hay không) và mỗi XHR long-polling bị từ chối được ghi lại.
import type { Page, Route, WebSocketRoute } from '@playwright/test';

/** Tham số đánh dấu kết nối bị từ chối (WebSocket thì kèm `e2e-route=1` để đi qua route của ws-control). */
const REFUSE_PARAM = 'e2e-refuse';
/** Mã đóng của trình duyệt khi kết nối WebSocket hỏng (không có bắt tay đóng). */
const ABNORMAL_CLOSE = 1006;
const ROUTE_PARAM = 'e2e-route';
/** Khoá trạng thái từ chối trên `window`. */
const REFUSE_KEY = '__e2eRefuse';

export interface RefuseEntry {
  readonly transport: 'websocket' | 'polling';
  /** performance.now() của trang lúc tạo WebSocket / mở XHR (lúc bắt đầu lần thử với websocket). */
  readonly t: number;
  /** Date.now() của trang. */
  readonly w: number;
  readonly refused: boolean;
  /** WebSocket đã mở (chỉ có nghĩa với websocket). */
  readonly opened: boolean;
  /** performance.now() của trang lúc WebSocket đóng; `null` nếu còn mở hoặc là XHR. */
  readonly closedT: number | null;
}

interface RefuseState {
  on: boolean;
  /** Hết từ chối khi performance.now() ≥ `until`; `null` = tới khi tắt. */
  until: number | null;
  log: RefuseEntry[];
}

/** URL (WebSocket hoặc long-polling) mang dấu của kết nối bị từ chối. */
export function isRefusedUrl(url: string): boolean {
  return new URL(url).searchParams.get(REFUSE_PARAM) === '1';
}

/**
 * Init script: bọc hàm dựng `WebSocket` (cài SAU installRouteMark, nên bọc lớp đó) và `XMLHttpRequest.prototype.open`.
 * Gọi trước lần `goto` đầu tiên của trang.
 */
export async function installRefuseMark(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, refuseParam, routeParam }: { key: string; refuseParam: string; routeParam: string }) => {
      type Entry = { -readonly [K in keyof RefuseEntry]: RefuseEntry[K] };
      const state: { on: boolean; until: number | null; log: Entry[] } = { on: false, until: null, log: [] };
      Object.defineProperty(window, key, { value: state, configurable: true });
      const refusing = (): boolean => state.on && (state.until === null || performance.now() < state.until);
      const mark = (url: string | URL, params: readonly string[]): string => {
        const u = new URL(String(url), location.href);
        for (const p of params) u.searchParams.set(p, '1');
        return u.toString();
      };
      const Base = window.WebSocket;
      class RefusableWebSocket extends Base {
        constructor(url: string | URL, protocols?: string | string[]) {
          const io = String(url).includes('/socket.io/');
          const refused = io && refusing();
          super(refused ? mark(url, [routeParam, refuseParam]) : url, protocols);
          if (!io) return;
          const entry: Entry = {
            transport: 'websocket',
            t: performance.now(),
            w: Date.now(),
            refused,
            opened: false,
            closedT: null,
          };
          state.log.push(entry);
          this.addEventListener('open', () => {
            entry.opened = true;
          });
          // Listener này đăng ký trước `onclose` của engine.io (gán sau khi dựng), nên `error` tới engine trước `close`.
          this.addEventListener('close', () => {
            entry.closedT = performance.now();
            if (refused && !entry.opened) this.dispatchEvent(new Event('error'));
          });
        }
      }
      window.WebSocket = RefusableWebSocket;
      const originalOpen = XMLHttpRequest.prototype.open as (this: XMLHttpRequest, ...args: unknown[]) => void;
      XMLHttpRequest.prototype.open = function open(
        this: XMLHttpRequest,
        method: string,
        url: string | URL,
        ...rest: unknown[]
      ): void {
        const text = String(url);
        let target: string | URL = url;
        if (text.includes('/socket.io/') && text.includes('transport=polling') && refusing()) {
          target = mark(url, [refuseParam]);
          state.log.push({
            transport: 'polling',
            t: performance.now(),
            w: Date.now(),
            refused: true,
            opened: false,
            closedT: null,
          });
        }
        originalOpen.call(this, method, target, ...rest);
      };
    },
    { key: REFUSE_KEY, refuseParam: REFUSE_PARAM, routeParam: ROUTE_PARAM },
  );
}

/**
 * Đổi trạng thái từ chối trong trang: `{ on: true }` bật (tới khi tắt), `{ until: t }` hết từ chối lúc đồng hồ trang
 * đạt `t`, `{ on: false }` tắt ngay. Trả performance.now() của trang lúc đổi (trang đã đóng thì `null`).
 */
export async function setPageRefusal(
  page: Page,
  change: { readonly on: boolean } | { readonly until: number },
): Promise<number | null> {
  return page
    .evaluate(
      ({ key, change: c }) => {
        const s = (window as unknown as Record<string, unknown>)[key] as RefuseState | undefined;
        if (s === undefined) throw new Error('ws-refuse: thiếu init script (installRefuseMark)');
        if ('until' in c) s.until = c.until;
        else {
          s.on = c.on;
          s.until = null;
        }
        return performance.now();
      },
      { key: REFUSE_KEY, change },
    )
    .catch((error: unknown) => {
      if (page.isClosed()) return null;
      throw error;
    });
}

/** Các lần tạo WebSocket `/socket.io/` và XHR long-polling bị từ chối của trang có mốc trang > `afterT`. */
export async function readRefuseLog(page: Page, afterT = Number.NEGATIVE_INFINITY): Promise<RefuseEntry[]> {
  const log = await page.evaluate((key) => {
    const s = (window as unknown as Record<string, unknown>)[key] as RefuseState | undefined;
    return s === undefined ? [] : s.log;
  }, REFUSE_KEY);
  return log.filter((e) => e.t > afterT);
}

/** Lần thử bị từ chối, ghi ở cả trang và tiến trình test. */
export interface RefusalReport {
  /** Ghi trong trang (mốc trang): mọi lần tạo WebSocket `/socket.io/` và mọi XHR long-polling bị từ chối. */
  readonly entries: readonly RefuseEntry[];
  /** Date.now() của tiến trình test lúc route đóng một WebSocket bị từ chối. */
  readonly routeClosedAt: readonly number[];
  /** Date.now() của tiến trình test lúc `page.route` huỷ một XHR long-polling bị từ chối. */
  readonly pollingAbortedAt: readonly number[];
}

/** Phần API công khai của chế độ từ chối (ws-control gộp vào `WsControl`). */
export interface RefuseControl {
  /** Từ chối mọi kết nối mới của trang (cả hai transport) tới khi `restoreAt` / `restore`. Gọi trước `cut()`. */
  refuse(): Promise<void>;
  /** Hết từ chối đúng lúc đồng hồ trang (performance.now()) đạt `pageT`; quyết định trong trang. */
  restoreAt(pageT: number): Promise<void>;
  /** Hết từ chối ngay; trả performance.now() của trang lúc đổi. */
  restore(): Promise<number | null>;
  /** Lần thử ghi được, chỉ lấy mục trong trang có mốc > `afterT`. */
  refusals(afterT?: number): Promise<RefusalReport>;
}

/** Phía tiến trình test của chế độ từ chối: route WebSocket và `page.route` của ws-control gọi hai hàm `…IfRefused`. */
export interface Refusal extends RefuseControl {
  /** WebSocket mang dấu từ chối: đóng ngay, không nối tới server; trả `true` nếu đã xử lý. */
  closeIfRefused(ws: WebSocketRoute): Promise<boolean>;
  /** XHR long-polling mang dấu từ chối: huỷ `connectionrefused`; trả `true` nếu đã xử lý. */
  abortIfRefused(route: Route): Promise<boolean>;
  /** Dọn: tắt từ chối trong trang (trang đã đóng thì bỏ qua). */
  dispose(): Promise<void>;
}

/** `ensureRoute`: cài route WebSocket của ws-control (khớp URL mang `e2e-route=1`) nếu chưa cài. */
export function createRefusal(page: Page, ensureRoute: () => Promise<void>): Refusal {
  const routeClosedAt: number[] = [];
  const pollingAbortedAt: number[] = [];
  return {
    async refuse() {
      await ensureRoute();
      await setPageRefusal(page, { on: true });
    },
    async restoreAt(pageT) {
      await setPageRefusal(page, { until: pageT });
    },
    restore: () => setPageRefusal(page, { on: false }),
    async refusals(afterT) {
      const entries = await readRefuseLog(page, afterT);
      return { entries, routeClosedAt: [...routeClosedAt], pollingAbortedAt: [...pollingAbortedAt] };
    },
    async closeIfRefused(ws) {
      if (!isRefusedUrl(ws.url())) return false;
      routeClosedAt.push(Date.now());
      // Đóng trước khi handler trả về: Playwright chỉ "mở" socket giả sau handler, lúc đó socket đã CLOSED.
      await ws.close({ code: ABNORMAL_CLOSE, reason: '' });
      return true;
    },
    async abortIfRefused(route) {
      if (!isRefusedUrl(route.request().url())) return false;
      pollingAbortedAt.push(Date.now());
      await route.abort('connectionrefused');
      return true;
    },
    async dispose() {
      await setPageRefusal(page, { on: false }).catch(() => null); // trang đang chuyển trang hay đã hỏng: bỏ qua
    },
  };
}

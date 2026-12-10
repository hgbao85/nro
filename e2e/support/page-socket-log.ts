// Log frame Socket.IO /game ghi NGAY TRONG TRANG (init script, chạy trước mọi script của trang, cả sau khi tải lại):
// bọc `WebSocket.prototype.send` và gắn listener `message` cho mỗi socket ở lần gửi đầu tiên (client luôn gửi CONNECT
// /game trước khi nhận event nào của /game). Mỗi frame mang hai mốc của trang: `t` = performance.now() (thứ tự và
// khoảng thời gian trong một trang) và `w` = Date.now() của trang (so giữa hai trang trên cùng máy, QA-P1-12: số đo
// không lấy từ nhịp giao sự kiện của Playwright). Giữ gói CONNECT/DISCONNECT/event/ack/CONNECT_ERROR của /game, bỏ
// `world:snapshot` (20 gói/giây, không spec nào cần trong log này). Không đổi dữ liệu, không đổi thứ tự xử lý.
// Thứ tự trong trang khác thứ tự frame mạng: frame tới trước khi JS xử lý message, nên kiểm "không có `move:input`
// nào sau `map:enter` tới ack" (D-29, WLD-08) phải dùng log này.
import type { Page } from '@playwright/test';
import { parseSocketFrame, type FrameDirection, type SocketFrame } from './socket-frames';

/** Khoá của mảng log trên `window` (support/chat.ts đọc trực tiếp các mục `{ dir, data }`). */
export const PAGE_LOG_KEY = '__E2E_SOCKET_ORDER__';
/** Khoá của danh sách socket /game của trang (theo thứ tự tạo), để ws-control cắt hoặc chèn frame ngay trong trang. */
export const PAGE_SOCKETS_KEY = '__e2eSockets';

export interface PageLogEntry {
  dir: FrameDirection;
  t: number;
  w: number;
  data: string;
  /** `readyState` của socket lúc trang gửi frame (1 = OPEN: frame đã giao cho kết nối đang mở). */
  rs?: number;
}

/** Cài log trong trang; gọi TRƯỚC lần `goto` đầu tiên của trang. Gọi lần hai trên cùng trang không cài thêm. */
export async function installPageSocketOrder(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, socketsKey }: { key: string; socketsKey: string }) => {
      const w = window as unknown as Record<string, unknown>;
      if (w[key] !== undefined) return;
      const log: PageLogEntry[] = [];
      const sockets: WebSocket[] = [];
      Object.defineProperty(window, key, { value: log, configurable: true });
      Object.defineProperty(window, socketsKey, { value: sockets, configurable: true });
      const keep = (data: string): boolean =>
        /^4[0-4]\/game/.test(data) && !data.startsWith('42/game,["world:snapshot"');
      const watched = new WeakSet<WebSocket>();
      const original = WebSocket.prototype.send;
      WebSocket.prototype.send = function send(
        this: WebSocket,
        data: string | ArrayBufferLike | Blob | ArrayBufferView,
      ) {
        if (!watched.has(this)) {
          watched.add(this);
          sockets.push(this);
          this.addEventListener('message', (e: MessageEvent<unknown>) => {
            if (typeof e.data === 'string' && keep(e.data)) {
              log.push({ dir: 'received', t: performance.now(), w: Date.now(), data: e.data });
            }
          });
        }
        if (typeof data === 'string' && keep(data)) {
          log.push({ dir: 'sent', t: performance.now(), w: Date.now(), data, rs: this.readyState });
        }
        original.call(this, data);
      };
    },
    { key: PAGE_LOG_KEY, socketsKey: PAGE_SOCKETS_KEY },
  );
}

/** Các mục thô của log trong trang (kèm `rs` của frame gửi). */
export async function readPageLogEntries(page: Page): Promise<PageLogEntry[]> {
  return page.evaluate((key: string) => {
    const log = (window as unknown as Record<string, unknown>)[key];
    return Array.isArray(log) ? (log as PageLogEntry[]) : [];
  }, PAGE_LOG_KEY);
}

/**
 * Frame theo đúng thứ tự JS của trang thấy (cần `installPageSocketOrder` trước khi mở trang). `clock`: 'page' →
 * `at` = performance.now() của trang; 'wall' → `at` = Date.now() của trang (so được giữa các trang).
 */
export async function readPageSocketOrder(page: Page, clock: 'page' | 'wall' = 'page'): Promise<SocketFrame[]> {
  const raw = await page.evaluate((key: string) => {
    const log = (window as unknown as Record<string, unknown>)[key];
    return Array.isArray(log) ? (log as PageLogEntry[]) : [];
  }, PAGE_LOG_KEY);
  const frames: SocketFrame[] = [];
  for (const entry of raw) {
    const frame = parseSocketFrame(entry.data, entry.dir, frames.length, clock === 'page' ? entry.t : entry.w);
    if (frame !== null) frames.push(frame);
  }
  return frames;
}

/**
 * Chờ (trong trang, mỗi rAF) tới khi log có frame `dir` của event `event` (kể cả gói có ack id) chứa chuỗi `contains`,
 * kể từ mục thứ `from` (`pageLogLength`).
 */
export async function waitPageFrame(
  page: Page,
  dir: FrameDirection,
  event: string,
  contains: string,
  options: { from?: number; timeoutMs: number },
): Promise<void> {
  await page.waitForFunction(
    ({ key, dir: d, event: name, needle, from }) => {
      const log = (window as unknown as Record<string, unknown>)[key];
      if (!Array.isArray(log)) return false;
      const isEvent = (data: string): boolean =>
        data.startsWith('42/game,') && data.slice(8).replace(/^\d*/, '').startsWith(`["${name}"`);
      return (log as PageLogEntry[]).slice(from).some((e) => e.dir === d && isEvent(e.data) && e.data.includes(needle));
    },
    { key: PAGE_LOG_KEY, dir, event, needle: contains, from: options.from ?? 0 },
    { polling: 'raf', timeout: options.timeoutMs },
  );
}

/** Chờ (trong trang, mỗi rAF) frame trang GỬI bắt đầu bằng `prefix` (ví dụ `41/game`) có mốc trang > `afterT`. */
export async function waitPageSent(
  page: Page,
  prefix: string,
  options: { afterT?: number; timeoutMs: number },
): Promise<PageLogEntry> {
  const handle = await page.waitForFunction(
    ({ key, prefix: head, after }) => {
      const log = (window as unknown as Record<string, unknown>)[key];
      if (!Array.isArray(log)) return false;
      return (log as PageLogEntry[]).find((e) => e.dir === 'sent' && e.t > after && e.data.startsWith(head)) ?? false;
    },
    { key: PAGE_LOG_KEY, prefix, after: options.afterT ?? -1 },
    { polling: 'raf', timeout: options.timeoutMs },
  );
  const entry = (await handle.jsonValue()) as PageLogEntry;
  await handle.dispose();
  return entry;
}

/** Số mục hiện có trong log của trang (mốc `from` cho lần chờ sau). */
export async function pageLogLength(page: Page): Promise<number> {
  return page.evaluate((key: string) => {
    const log = (window as unknown as Record<string, unknown>)[key];
    return Array.isArray(log) ? log.length : 0;
  }, PAGE_LOG_KEY);
}

const CLOSE_MARK_KEY = '__e2eLastDisconnectFrame';

/**
 * Init script: mỗi lần trang gửi gói DISCONNECT `41/game` thì ghi Date.now() của trang vào `localStorage` (ghi đồng
 * bộ, còn lại sau khi trang đóng, A-344). Khi đóng tab, log trong trang mất cùng trang, nên spec đọc mốc này từ một
 * trang mới cùng origin (`readDisconnectMark`). Mốc lấy ngay trước khi JS giao frame cho WebSocket, sớm hơn frame mạng
 * một chút, nên độ trễ đo từ mốc này không nhỏ hơn độ trễ thật. Ghi `localStorage` SAU khi giao frame: trong `pagehide`
 * của trang đang đóng, Firefox có lúc làm hỏng hoặc treo lần ghi đó (thử riêng: 8/8 lần), bộ đo không được làm mất gói.
 */
export async function installDisconnectMark(page: Page): Promise<void> {
  await page.addInitScript((key: string) => {
    const original = WebSocket.prototype.send;
    WebSocket.prototype.send = function send(this: WebSocket, data: string | ArrayBufferLike | Blob | ArrayBufferView) {
      const at = Date.now();
      original.call(this, data);
      if (typeof data !== 'string' || !data.startsWith('41/game')) return;
      try {
        window.localStorage.setItem(key, String(at));
      } catch {
        // localStorage bị chặn hoặc trang đang dỡ: bỏ qua, spec báo thiếu mốc
      }
    };
  }, CLOSE_MARK_KEY);
}

/** Mốc Date.now() (của trang) của gói `41/game` gần nhất mà một trang cùng origin đã gửi (null nếu chưa có). */
export async function readDisconnectMark(page: Page): Promise<number | null> {
  const raw = await page.evaluate((key) => window.localStorage.getItem(key), CLOSE_MARK_KEY);
  const at = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(at) ? at : null;
}

// Ghi frame Socket.IO của namespace /game mà trang gửi và nhận (T4, PROTOCOL.md mục 2, 5): event `42/game,[tên, ...]`
// (gói có ack: `42/game,<id>[tên, ...]`) và ack `43/game,<id>[...]`. Gói engine.io khác (ping/pong, CONNECT…) bị bỏ qua.
// Hai nguồn:
// - `recordSocketFrames(page)`: `page.on('websocket')` của Playwright, thời điểm = lúc frame qua tầng mạng (Date.now()
//   của tiến trình test) — dùng để đếm, lấy payload, chờ event.
// - `installPageSocketOrder(page)` + `readPageSocketOrder(page)`: bọc `WebSocket` trong trang bằng init script, ghi
//   thứ tự đúng như JS của trang thấy (performance.now()). Frame mạng tới trước khi JS xử lý message, nên kiểm "không
//   có `move:input` nào sau `map:enter` tới ack" (D-29, WLD-08) phải dùng thứ tự trong trang.
import type { Page } from '@playwright/test';

export type FrameDirection = 'sent' | 'received';

export interface SocketFrame {
  /** Thứ tự trong log (0, 1, 2…). */
  readonly index: number;
  /** Date.now() (recordSocketFrames) hoặc performance.now() của trang (readPageSocketOrder). */
  readonly at: number;
  readonly dir: FrameDirection;
  readonly type: 'event' | 'ack';
  /** Tên event (type 'event'), `null` với ack. */
  readonly event: string | null;
  /** Id ack của gói event có ack hoặc của gói ack. */
  readonly ackId: number | null;
  /** Tham số của event (không gồm tên) hoặc tham số của ack. */
  readonly args: readonly unknown[];
}

const PACKET = /^4([23])\/game,(\d*)([\s\S]*)$/;

/** Giải một frame text của engine.io; trả `null` nếu không phải EVENT/ACK của /game. */
export function parseSocketFrame(data: string, dir: FrameDirection, index: number, at: number): SocketFrame | null {
  const m = PACKET.exec(data);
  if (m === null) return null;
  let body: unknown;
  try {
    body = JSON.parse(m[3] ?? '');
  } catch {
    return null;
  }
  if (!Array.isArray(body)) return null;
  const ackId = m[2] === undefined || m[2] === '' ? null : Number(m[2]);
  if (m[1] === '3') return { index, at, dir, type: 'ack', event: null, ackId, args: body };
  const [name, ...args] = body as unknown[];
  if (typeof name !== 'string') return null;
  return { index, at, dir, type: 'event', event: name, ackId, args };
}

export interface SocketFrameLog {
  readonly frames: readonly SocketFrame[];
  /** Frame event `event` đã nhận/gửi, theo thứ tự. */
  received(event: string): SocketFrame[];
  sent(event: string): SocketFrame[];
  /** Chờ frame nhận được đầu tiên (kể từ `fromIndex`) là event `event` và thoả `match`. */
  waitForReceived(
    event: string,
    match?: (frame: SocketFrame) => boolean,
    options?: { timeoutMs?: number; fromIndex?: number },
  ): Promise<SocketFrame>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Bắt đầu ghi; gọi TRƯỚC khi trang mở socket (trước `enterWorld`). Socket mới (kết nối lại) cũng được ghi. */
export function recordSocketFrames(page: Page): SocketFrameLog {
  const frames: SocketFrame[] = [];
  const push = (dir: FrameDirection, payload: string | Buffer): void => {
    if (typeof payload !== 'string') return;
    const frame = parseSocketFrame(payload, dir, frames.length, Date.now());
    if (frame !== null) frames.push(frame);
  };
  page.on('websocket', (ws) => {
    if (!ws.url().includes('/socket.io/')) return;
    ws.on('framesent', (f) => push('sent', f.payload));
    ws.on('framereceived', (f) => push('received', f.payload));
  });
  const byEvent = (dir: FrameDirection, event: string): SocketFrame[] =>
    frames.filter((f) => f.dir === dir && f.type === 'event' && f.event === event);
  return {
    frames,
    received: (event) => byEvent('received', event),
    sent: (event) => byEvent('sent', event),
    async waitForReceived(event, match = () => true, options = {}) {
      const deadline = Date.now() + (options.timeoutMs ?? 15_000);
      const from = options.fromIndex ?? 0;
      for (;;) {
        const found = frames.find(
          (f) => f.index >= from && f.dir === 'received' && f.type === 'event' && f.event === event && match(f),
        );
        if (found !== undefined) return found;
        if (Date.now() > deadline) throw new Error(`Không nhận được frame "${event}" phù hợp trong thời hạn`);
        await sleep(25);
      }
    },
  };
}

/** Payload (tham số đầu) của frame dưới dạng object, hoặc ném lỗi. */
export function payloadOf(frame: SocketFrame): Record<string, unknown> {
  const first = frame.args[0];
  if (typeof first !== 'object' || first === null || Array.isArray(first)) {
    throw new Error(`Frame ${frame.event ?? 'ack'} không có payload object`);
  }
  return first as Record<string, unknown>;
}

const ORDER_KEY = '__E2E_SOCKET_ORDER__';

/**
 * Init script (chạy trước mọi script của trang, cả sau khi tải lại): bọc `WebSocket.prototype.send` và gắn listener
 * `message` cho mỗi socket ở lần gửi đầu tiên (client luôn gửi CONNECT /game trước khi nhận event nào của /game).
 * Chỉ giữ frame `42/game` và `43/game`. Không đổi dữ liệu, không đổi thứ tự xử lý của client.
 */
export async function installPageSocketOrder(page: Page): Promise<void> {
  await page.addInitScript((key: string) => {
    interface Entry {
      dir: 'sent' | 'received';
      t: number;
      data: string;
    }
    const log: Entry[] = [];
    Object.defineProperty(window, key, { value: log, configurable: true });
    const keep = (data: string): boolean => data.startsWith('42/game') || data.startsWith('43/game');
    const watched = new WeakSet<WebSocket>();
    const original = WebSocket.prototype.send;
    WebSocket.prototype.send = function send(this: WebSocket, data: string | ArrayBufferLike | Blob | ArrayBufferView) {
      if (!watched.has(this)) {
        watched.add(this);
        this.addEventListener('message', (e: MessageEvent<unknown>) => {
          if (typeof e.data === 'string' && keep(e.data))
            log.push({ dir: 'received', t: performance.now(), data: e.data });
        });
      }
      if (typeof data === 'string' && keep(data)) log.push({ dir: 'sent', t: performance.now(), data });
      original.call(this, data);
    };
  }, ORDER_KEY);
}

/** Frame theo đúng thứ tự JS của trang thấy (cần `installPageSocketOrder` trước khi mở trang). */
export async function readPageSocketOrder(page: Page): Promise<SocketFrame[]> {
  const raw = await page.evaluate((key: string) => {
    const log = (window as unknown as Record<string, unknown>)[key];
    return Array.isArray(log) ? (log as { dir: FrameDirection; t: number; data: string }[]) : [];
  }, ORDER_KEY);
  const frames: SocketFrame[] = [];
  for (const entry of raw) {
    const frame = parseSocketFrame(entry.data, entry.dir, frames.length, entry.t);
    if (frame !== null) frames.push(frame);
  }
  return frames;
}

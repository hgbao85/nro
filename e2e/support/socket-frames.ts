// Ghi frame Socket.IO của namespace /game mà trang gửi và nhận (PROTOCOL.md mục 2, 5): CONNECT
// `40/game,{auth}` (trang gửi) và `40/game,{sid}` (server trả), DISCONNECT `41/game,`, event `42/game,[tên, ...]` (gói có
// ack: `42/game,<id>[tên, ...]`), ack `43/game,<id>[...]` và CONNECT_ERROR `44/game,{message, data}`. Gói engine.io khác
// (open, ping/pong) bị bỏ qua. Ba nguồn, cùng một kiểu log:
// - `recordSocketFrames(page)`: `page.on('websocket')` của Playwright, thời điểm = lúc Playwright giao sự kiện frame
//   (Date.now() của tiến trình test, có thể trễ vài giây khi máy bận) — chỉ dùng để đếm, lấy payload, chờ event.
// - `ws-control.ts` (trang đã `routeWebSocket`): `page.on('websocket')` không thấy socket đã route, nên log của
//   ws-control là nguồn frame duy nhất của trang đó (A-314); nó dựng cùng `SocketFrameLog` bằng `createFrameLog()`.
// - `page-socket-log.ts`: log ghi ngay trong trang (init script), mốc là đồng hồ của trang. Mọi phép đo thời gian
//   (QA-P1-12) và kiểm thứ tự trong trang (D-29, WLD-08) dùng log đó, không dùng mốc của hai nguồn trên.
import type { Page } from '@playwright/test';

export type FrameDirection = 'sent' | 'received';
export type FrameType = 'connect' | 'disconnect' | 'event' | 'ack' | 'connect-error';

export interface SocketFrame {
  /** Thứ tự trong log (0, 1, 2…). */
  readonly index: number;
  /** Date.now() của tiến trình test (recordSocketFrames, ws-control) hoặc mốc của trang (readPageSocketOrder). */
  readonly at: number;
  readonly dir: FrameDirection;
  readonly type: FrameType;
  /** Tên event (type 'event'), `null` với loại khác. */
  readonly event: string | null;
  /** Id ack của gói event có ack hoặc của gói ack. */
  readonly ackId: number | null;
  /** Tham số của event (không gồm tên), của ack, hoặc `[payload]` của CONNECT/CONNECT_ERROR (`[]` khi không có). */
  readonly args: readonly unknown[];
}

const PACKET = /^4([0-4])\/game,(\d*)([\s\S]*)$/;
const TYPES: Readonly<Record<string, FrameType>> = {
  '0': 'connect',
  '1': 'disconnect',
  '2': 'event',
  '3': 'ack',
  '4': 'connect-error',
};

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

/** Giải một frame text của engine.io; trả `null` nếu không phải gói Socket.IO của /game. */
export function parseSocketFrame(data: string, dir: FrameDirection, index: number, at: number): SocketFrame | null {
  const m = PACKET.exec(data);
  if (m === null) return null;
  const type = TYPES[m[1] ?? ''];
  if (type === undefined) return null;
  const rest = m[3] ?? '';
  const base = { index, at, dir, type, event: null, ackId: null };
  if (type === 'connect' || type === 'disconnect' || type === 'connect-error') {
    const digits = m[2] ?? '';
    const text = `${digits}${rest}`.trim();
    if (text === '') return { ...base, args: [] };
    const body = parseJson(text);
    return body.ok ? { ...base, args: [body.value] } : null;
  }
  const body = parseJson(rest);
  if (!body.ok || !Array.isArray(body.value)) return null;
  const values: unknown[] = body.value;
  const ackId = m[2] === undefined || m[2] === '' ? null : Number(m[2]);
  if (type === 'ack') return { ...base, ackId, args: values };
  const [name, ...args] = values;
  if (typeof name !== 'string') return null;
  return { ...base, event: name, ackId, args };
}

export interface FrameWaitOptions {
  timeoutMs?: number;
  fromIndex?: number;
}

export interface SocketFrameLog {
  readonly frames: readonly SocketFrame[];
  /** Frame event `event` đã nhận/gửi, theo thứ tự. */
  received(event: string): SocketFrame[];
  sent(event: string): SocketFrame[];
  /** Frame theo loại gói (ví dụ CONNECT mà trang gửi: `ofType('sent', 'connect')`). */
  ofType(dir: FrameDirection, type: FrameType): SocketFrame[];
  /** Chờ frame nhận được đầu tiên (kể từ `fromIndex`) là event `event` và thoả `match`. */
  waitForReceived(
    event: string,
    match?: (frame: SocketFrame) => boolean,
    options?: FrameWaitOptions,
  ): Promise<SocketFrame>;
  /** Chờ frame đầu tiên (kể từ `fromIndex`) thoả `match`. */
  waitFor(match: (frame: SocketFrame) => boolean, what: string, options?: FrameWaitOptions): Promise<SocketFrame>;
}

export interface FrameLogWriter {
  readonly log: SocketFrameLog;
  /** Thêm một frame text (frame không phải gói /game bị bỏ). */
  push(dir: FrameDirection, data: string, at?: number): SocketFrame | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Log frame rỗng; `recordSocketFrames` và ws-control ghi vào đây. */
export function createFrameLog(): FrameLogWriter {
  const frames: SocketFrame[] = [];
  const byEvent = (dir: FrameDirection, event: string): SocketFrame[] =>
    frames.filter((f) => f.dir === dir && f.type === 'event' && f.event === event);
  const waitFor = async (
    match: (frame: SocketFrame) => boolean,
    what: string,
    options: FrameWaitOptions = {},
  ): Promise<SocketFrame> => {
    const deadline = Date.now() + (options.timeoutMs ?? 30_000);
    const from = options.fromIndex ?? 0;
    for (;;) {
      const found = frames.find((f) => f.index >= from && match(f));
      if (found !== undefined) return found;
      if (Date.now() > deadline) throw new Error(`Không thấy frame ${what} trong thời hạn`);
      await sleep(25);
    }
  };
  const log: SocketFrameLog = {
    frames,
    received: (event) => byEvent('received', event),
    sent: (event) => byEvent('sent', event),
    ofType: (dir, type) => frames.filter((f) => f.dir === dir && f.type === type),
    waitForReceived: (event, match = () => true, options = {}) =>
      waitFor(
        (f) => f.dir === 'received' && f.type === 'event' && f.event === event && match(f),
        `"${event}"`,
        options,
      ),
    waitFor,
  };
  return {
    log,
    push(dir, data, at = Date.now()) {
      const frame = parseSocketFrame(data, dir, frames.length, at);
      if (frame !== null) frames.push(frame);
      return frame;
    },
  };
}

/** Bắt đầu ghi; gọi TRƯỚC khi trang mở socket (trước `enterWorld`). Socket mới (kết nối lại) cũng được ghi. */
export function recordSocketFrames(page: Page): SocketFrameLog {
  const writer = createFrameLog();
  const push = (dir: FrameDirection, payload: string | Buffer): void => {
    if (typeof payload === 'string') writer.push(dir, payload);
  };
  page.on('websocket', (ws) => {
    if (!ws.url().includes('/socket.io/')) return;
    ws.on('framesent', (f) => push('sent', f.payload));
    ws.on('framereceived', (f) => push('received', f.payload));
  });
  return writer.log;
}

/** Payload (tham số đầu) của frame dưới dạng object, hoặc ném lỗi. */
export function payloadOf(frame: SocketFrame): Record<string, unknown> {
  const first = frame.args[0];
  if (typeof first !== 'object' || first === null || Array.isArray(first)) {
    throw new Error(`Frame ${frame.event ?? frame.type} không có payload object`);
  }
  return first as Record<string, unknown>;
}

/** `eids` của một frame `entity:despawn` (mảng rỗng nếu payload hỏng). */
export function despawnEids(frame: SocketFrame): number[] {
  const eids = payloadOf(frame).eids;
  return Array.isArray(eids) ? eids.filter((e): e is number => typeof e === 'number') : [];
}

/** Người chơi (eid và nhãn tên) trong một frame `entity:spawn`; bỏ phần tử hỏng. */
export function spawnedEntities(frame: SocketFrame): { eid: number; label: string }[] {
  const entities = payloadOf(frame).entities;
  if (!Array.isArray(entities)) return [];
  const out: { eid: number; label: string }[] = [];
  for (const e of entities) {
    if (typeof e !== 'object' || e === null) continue;
    const { eid, name } = e as { eid?: unknown; name?: unknown };
    if (typeof eid === 'number' && typeof name === 'string') out.push({ eid, label: name });
  }
  return out;
}

// Client Socket.IO cho integration test namespace `/game` (PROTOCOL.md mục 1.4, 2, 5): ghi lại mọi event S→C kèm
// thời điểm nhận, đọc tuần tự theo từng tên event (`next`, `waitFor` không bỏ sót event tới trước lúc gọi), và các
// thao tác vào game thường dùng. Socket không định kiểu event để test gửi được cả gói sai (event lạ, payload thừa).
import {
  type ConnectErrorData,
  ConnectErrorDataSchema,
  type EntityDespawnPayload,
  type EntitySpawnPayload,
  type EntityTuple,
  type ErrorCode,
  ErrorCode as ErrorCodes,
  type HandshakeErrorCode,
  type MapEnterPayload,
  type PlayerStatsPayload,
  PROTOCOL_VERSION,
  type SessionWelcomePayload,
  SOCKET_NAMESPACE,
  SOCKET_PATH,
  type WorldSnapshot,
} from '@dw/shared';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import type { TestPlayer } from './player-fixtures';

export type { ClientSocket };

export interface LoggedEvent {
  event: string;
  payload: unknown;
  /** `Date.now()` lúc client nhận. */
  at: number;
}

export interface GameClient {
  socket: ClientSocket;
  log: LoggedEvent[];
  /** Lần kế tiếp (chưa đọc) của `event`, kể cả đã tới trước lúc gọi. */
  next(event: string, timeoutMs?: number): Promise<unknown>;
  /** Lần kế tiếp (chưa đọc) của `event` thoả `predicate`; các lần không thoả bị bỏ qua. */
  waitFor(event: string, predicate: (p: unknown) => boolean, timeoutMs?: number): Promise<unknown>;
  connectError(timeoutMs?: number): Promise<ConnectErrorData>;
  /** Chờ `session:welcome` + `map:enter`, gửi `map:ready` (ack ok), chờ `player:stats`. */
  enterWorld(): Promise<{ welcome: SessionWelcomePayload; enter: MapEnterPayload; stats: PlayerStatsPayload }>;
  /** Gửi `count` gói `move:input [seq, buttons]` cách nhau `intervalMs` (0 = liền một lượt); trả seq cuối. */
  sendInputs(buttons: number, count: number, intervalMs?: number): Promise<number>;
  /** `chat:send { channel: 'map', text }` có ack; trả ack thô (quá hạn → reject). */
  sendChat(text: string): Promise<unknown>;
  /**
   * Đóng transport engine.io mà không gửi DISCONNECT của namespace: server thấy `transport close` (mất mạng,
   * PROTOCOL.md mục 2.8). Dùng với `reconnection: false`.
   */
  closeTransport(): void;
  close(): void;
}

export interface ConnectGameOptions {
  transports?: ('websocket' | 'polling')[];
  /** Mặc định giữ `reconnection` của Socket.IO để kiểm được `socket.active`; test đóng transport thì tắt. */
  reconnection?: boolean;
}

const DEFAULT_TIMEOUT_MS = 5_000;
const ACK_TIMEOUT_MS = 5_000;
const HANDSHAKE_CODES: ReadonlySet<string> = new Set<HandshakeErrorCode>([
  ErrorCodes.PROTOCOL_MISMATCH,
  ErrorCodes.AUTH_INVALID,
  ErrorCodes.AUTH_EXPIRED,
  ErrorCodes.ACCOUNT_BANNED,
  ErrorCodes.MAINTENANCE,
  ErrorCodes.CHARACTER_NOT_FOUND,
  ErrorCodes.SERVER_FULL,
  ErrorCodes.RATE_LIMITED,
  ErrorCodes.INTERNAL,
]);

const isHandshakeCode = (code: string): code is HandshakeErrorCode => HANDSHAKE_CODES.has(code);

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** `auth` hợp lệ của handshake (PROTOCOL.md mục 2.1); `over` ghi đè hoặc thêm trường (test trường sai). */
export function handshakeAuth(
  player: TestPlayer,
  characterId: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    token: player.bearer.replace(/^Bearer /, ''),
    characterId,
    protocolVersion: PROTOCOL_VERSION,
    clientVersion: '0.1.0',
    ...over,
  };
}

/** Ack của `map:ready`/`chat:send` hoặc gói có hàm ack ở cuối; quá hạn → reject. */
export function emitWithAck(socket: ClientSocket, event: string, ...args: unknown[]): Promise<unknown> {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, ...args) as Promise<unknown>;
}

export function errorCodeOfAck(ack: unknown): ErrorCode | 'OK' | undefined {
  if (typeof ack !== 'object' || ack === null || !('ok' in ack)) return undefined;
  if (ack.ok === true) return 'OK';
  return 'code' in ack && typeof ack.code === 'string' ? (ack.code as ErrorCode) : undefined;
}

/** Tuple của `eid` trong một `world:snapshot` (không có → undefined). */
export function entityTuple(s: WorldSnapshot, eid: number): EntityTuple | undefined {
  return s[3].find((t) => t[0] === eid);
}

/** Tuple mới nhất của `eid` qua các `world:snapshot` đã nhận (snapshot delta chỉ chứa entity đổi, PROTOCOL.md mục 5.12). */
export function lastKnownTuple(c: GameClient, eid: number): EntityTuple | undefined {
  for (let i = c.log.length - 1; i >= 0; i -= 1) {
    const entry = c.log[i];
    if (entry === undefined || entry.event !== 'world:snapshot') continue;
    const found = entityTuple(entry.payload as WorldSnapshot, eid);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Mọi tuple của `eid` trong các `world:snapshot` của nhật ký, kể từ vị trí `from`. */
export function tuplesOf(c: GameClient, eid: number, from = 0): EntityTuple[] {
  return c.log.slice(from).flatMap((e) => {
    const tuple = e.event === 'world:snapshot' ? entityTuple(e.payload as WorldSnapshot, eid) : undefined;
    return tuple === undefined ? [] : [tuple];
  });
}

/** Đã nhận `entity:spawn` chứa `eid`. */
export const sawSpawn = (c: GameClient, eid: number): boolean =>
  c.log.some(
    (e) => e.event === 'entity:spawn' && (e.payload as EntitySpawnPayload).entities.some((x) => x.eid === eid),
  );

/** Đã nhận `entity:despawn` chứa `eid`. */
export const sawDespawn = (c: GameClient, eid: number): boolean =>
  c.log.some((e) => e.event === 'entity:despawn' && (e.payload as EntityDespawnPayload).eids.includes(eid));

export function connectGame(
  baseUrl: string,
  auth: Record<string, unknown> | undefined,
  opts: ConnectGameOptions = {},
): GameClient {
  const socket = io(`${baseUrl}${SOCKET_NAMESPACE}`, {
    path: SOCKET_PATH,
    transports: opts.transports ?? ['websocket'],
    forceNew: true,
    reconnection: opts.reconnection ?? true,
    ...(auth === undefined ? {} : { auth }),
  });
  const log: LoggedEvent[] = [];
  const cursor = new Map<string, number>();
  const waiters = new Set<() => void>();
  const connectErrors: unknown[] = [];
  let seq = 0;

  const notify = (): void => {
    for (const w of [...waiters]) w();
  };
  socket.onAny((event: string, ...args: unknown[]) => {
    log.push({ event, payload: args[0], at: Date.now() });
    notify();
  });
  socket.on('connect_error', (err: Error & { data?: unknown }) => {
    connectErrors.push(err.data);
    notify();
  });

  /** Chờ tới khi `find()` trả giá trị khác undefined, hoặc quá hạn. */
  const until = <T>(find: () => T | undefined, timeoutMs: number, what: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const first = find();
      if (first !== undefined) return resolve(first);
      const check = (): void => {
        const found = find();
        if (found === undefined) return;
        clearTimeout(timer);
        waiters.delete(check);
        resolve(found);
      };
      const timer = setTimeout(() => {
        waiters.delete(check);
        const seen = log.map((e) => e.event).join(', ');
        reject(new Error(`game-client: quá ${timeoutMs} ms chờ ${what} (đã nhận: ${seen || 'không có'})`));
      }, timeoutMs);
      waiters.add(check);
    });

  const take = (event: string, predicate: (p: unknown) => boolean): { payload: unknown } | undefined => {
    for (let i = (cursor.get(event) ?? -1) + 1; i < log.length; i += 1) {
      const entry = log[i];
      if (entry === undefined || entry.event !== event || !predicate(entry.payload)) continue;
      cursor.set(event, i);
      return { payload: entry.payload };
    }
    return undefined;
  };

  const client: GameClient = {
    socket,
    log,
    next: async (event, timeoutMs = DEFAULT_TIMEOUT_MS) =>
      (await until(() => take(event, () => true), timeoutMs, event)).payload,
    waitFor: async (event, predicate, timeoutMs = DEFAULT_TIMEOUT_MS) =>
      (await until(() => take(event, predicate), timeoutMs, `${event} thoả điều kiện`)).payload,
    connectError: async (timeoutMs = DEFAULT_TIMEOUT_MS) => {
      const raw = await until(
        () => (connectErrors.length > 0 ? { v: connectErrors[0] } : undefined),
        timeoutMs,
        'connect_error',
      );
      const parsed = ConnectErrorDataSchema.safeParse(raw.v);
      if (!parsed.success || !isHandshakeCode(parsed.data.code)) {
        throw new Error(`connect_error.data sai dạng: ${JSON.stringify(raw.v)}`);
      }
      const { code, message, retryAfterMs } = parsed.data;
      return { code, message: message ?? '', ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
    },
    enterWorld: async () => {
      const welcome = (await client.next('session:welcome')) as SessionWelcomePayload;
      const enter = (await client.next('map:enter')) as MapEnterPayload;
      const ack = await emitWithAck(socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
      if (errorCodeOfAck(ack) !== 'OK') throw new Error(`map:ready bị từ chối: ${JSON.stringify(ack)}`);
      const stats = (await client.next('player:stats')) as PlayerStatsPayload;
      return { welcome, enter, stats };
    },
    sendInputs: async (buttons, count, intervalMs = 50) => {
      for (let i = 0; i < count; i += 1) {
        seq += 1;
        socket.emit('move:input', [seq, buttons]);
        if (intervalMs > 0 && i < count - 1) await new Promise((resolve) => setTimeout(resolve, intervalMs));
      }
      return seq;
    },
    sendChat: (text) => emitWithAck(socket, 'chat:send', { channel: 'map', text }),
    closeTransport: () => {
      socket.io.engine.close();
    },
    close: () => {
      waiters.clear();
      socket.offAny();
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
  return client;
}

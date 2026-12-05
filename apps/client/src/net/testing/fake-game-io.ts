// Bản giả `GameIoSocket` cho test của GameSocket (không mạng): ghi lại emit và ack, cho test tự phát event server,
// mô phỏng hành vi của socket.io-client 4.8 mà GameSocket dựa vào: `disconnect()` khi đang nối phát `disconnect`
// ('io client disconnect') đồng bộ; `auth` được gọi ở mỗi `connect()` (gói CONNECT).
import type { ClientToServerEvents, HandshakeAuth, MapReadyPayload } from '@dw/shared';
import type { AuthProvider, GameIoSocket } from '../game-socket-types';

type Listener = (...args: unknown[]) => void;

export interface RecordedEmit {
  event: string;
  args: unknown[];
}

export interface PendingAck {
  readonly payload: MapReadyPayload;
  readonly timeoutMs: number;
  /** Trả lời ack (giống server gọi callback). */
  reply(res: unknown): void;
  /** Hết hạn chờ ack (giống `socket.timeout(ms)`). */
  timeout(): void;
}

export class FakeGameIo implements GameIoSocket {
  connected = false;
  readonly sendBuffer: unknown[] = [];
  readonly emits: RecordedEmit[] = [];
  readonly acks: PendingAck[] = [];
  /** `auth` mà GameSocket gửi ở mỗi gói CONNECT (theo thứ tự). */
  readonly authSent: HandshakeAuth[] = [];
  connectCalls = 0;
  disconnectCalls = 0;
  private readonly listeners = new Map<string, Set<Listener>>();

  constructor(readonly auth: AuthProvider) {}

  connect(): void {
    this.connectCalls += 1;
    this.auth((a) => {
      this.authSent.push(a);
    });
  }

  disconnect(): void {
    this.disconnectCalls += 1;
    if (!this.connected) return;
    this.connected = false;
    this.fire('disconnect', 'io client disconnect');
  }

  on(event: string, fn: (...args: never[]) => void): void {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    set.add(fn as Listener);
    this.listeners.set(event, set);
  }

  off(event?: string): void {
    if (event === undefined) this.listeners.clear();
    else this.listeners.delete(event);
  }

  emit<K extends keyof ClientToServerEvents>(event: K, ...args: Parameters<ClientToServerEvents[K]>): void {
    this.emits.push({ event, args });
    if (!this.connected) this.sendBuffer.push([event, ...args]);
  }

  emitWithAckTimeout(
    event: 'map:ready',
    payload: MapReadyPayload,
    timeoutMs: number,
    cb: (err: Error | null, res: unknown) => void,
  ): void {
    this.emits.push({ event, args: [payload] });
    let done = false;
    const once = (err: Error | null, res: unknown): void => {
      if (done) return;
      done = true;
      cb(err, res);
    };
    this.acks.push({
      payload,
      timeoutMs,
      reply: (res) => once(null, res),
      timeout: () => once(new Error('operation has timed out'), undefined),
    });
  }

  // ---- điều khiển từ test ----

  /** Server chấp nhận CONNECT: `connected = true` rồi phát `connect`. */
  acceptConnect(): void {
    this.connected = true;
    this.fire('connect');
  }

  /** Phát một event như server gửi tới (kể cả `connect_error`, `disconnect`). */
  fire(event: string, ...args: unknown[]): void {
    if (event === 'disconnect') this.connected = false;
    for (const fn of [...(this.listeners.get(event) ?? [])]) fn(...args);
  }

  /** `connect_error` từ middleware server: Error có `data`. */
  rejectConnect(data: Record<string, unknown> | undefined): void {
    this.connected = false;
    const err = Object.assign(new Error(typeof data?.code === 'string' ? data.code : 'xhr poll error'), { data });
    this.fire('connect_error', err);
  }

  emitted(event: string): RecordedEmit[] {
    return this.emits.filter((e) => e.event === event);
  }

  lastAck(): PendingAck {
    const ack = this.acks[this.acks.length - 1];
    if (ack === undefined) throw new Error('chưa có ack map:ready nào');
    return ack;
  }
}

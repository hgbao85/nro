// Một bot Socket.IO `/game` (PROTOCOL.md mục 2, 5): handshake như client thật (websocket, auth {token, characterId,
// protocolVersion, clientVersion}), `session:welcome` → `map:enter` → `map:ready` (ack) → ACTIVE; `time:ping` dồn 3 gói
// rồi mỗi 2 s; vị trí của mình đọc từ `world:snapshot`. Không tự kết nối lại: một bot rơi là một lần "bị ngắt".
import {
  ACK_TIMEOUT_MS,
  type ClientToServerEvents,
  type MapEnterPayload,
  PING_BURST_GAP_MS,
  PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  type ServerToClientEvents,
  SOCKET_NAMESPACE,
  SOCKET_PATH,
  TIME_PING_BURST,
  type WorldSnapshot,
} from '@dw/shared';
import { io, type Socket } from 'socket.io-client';
import type { Incident } from './report';
import { ByteMeter } from './traffic';

export type BotPhase = 'connecting' | 'loading' | 'active' | 'closed';

export interface BotHooks {
  /** Ghi sự cố (ngắt, kick, lỗi kết nối, event `error`, ack lỗi). */
  incident(kind: Incident['kind'], detail: string): void;
  /** Đếm event `error` theo mã. */
  socketError(code: string): void;
}

export interface BotConfig {
  serverUrl: string;
  token: string;
  characterId: string;
  clientVersion: string;
}

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** `connect_error` khi bot mở socket; `code` = mã server trả (ví dụ RATE_LIMITED), null khi lỗi tầng transport. */
export class BotConnectError extends Error {
  override readonly name = 'BotConnectError';
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
  }
}

function readAckError(ack: unknown): string | null {
  if (typeof ack !== 'object' || ack === null) return 'ACK_INVALID';
  if ('ok' in ack && ack.ok === true) return null;
  return 'code' in ack && typeof ack.code === 'string' ? ack.code : 'ACK_INVALID';
}

export class BotClient {
  readonly meter = new ByteMeter();
  phase: BotPhase = 'connecting';
  eid: number | null = null;
  mapId: string | null = null;
  instanceId: string | null = null;
  x: number | null = null;
  /** Đếm snapshot (chỉ khi `counting`). */
  counting = false;
  snapshots = 0;
  movingSnapshots = 0;
  chat = { sent: 0, ok: 0, rejected: 0 };
  private seq = 0;
  private closing = false;
  private socket: GameSocket | null = null;
  private readonly timers = new Set<NodeJS.Timeout>();
  private readyWaiters: (() => void)[] = [];
  /** Huỷ lần `connect()` đang chờ (khi `close()` trước lúc vào thế giới). */
  private cancelConnect: (() => void) | null = null;

  constructor(
    readonly username: string,
    private readonly hooks: BotHooks,
  ) {}

  /** Mở socket; resolve khi `map:ready` đầu tiên được ack (ACTIVE), reject khi lỗi kết nối hoặc quá `timeoutMs`. */
  connect(cfg: BotConfig, timeoutMs: number): Promise<void> {
    const socket: GameSocket = io(`${cfg.serverUrl}${SOCKET_NAMESPACE}`, {
      path: SOCKET_PATH,
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: {
        token: cfg.token,
        characterId: cfg.characterId,
        protocolVersion: PROTOCOL_VERSION,
        clientVersion: cfg.clientVersion,
      },
    });
    this.socket = socket;
    // Engine đã được tạo đồng bộ trong io() (autoConnect); không tự kết nối lại nên chỉ có một engine để gắn bộ đếm.
    socket.io.engine.on('packet', (p) => this.meter.onDown(p));
    socket.io.engine.on('packetCreate', (p) => this.meter.onUp(p));
    this.bindEvents(socket);
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`${this.username}: quá ${timeoutMs} ms chưa vào được thế giới`));
      }, timeoutMs);
      const onReady = (): void => {
        cleanup();
        resolve();
      };
      const onError = (err: Error & { data?: unknown }): void => {
        cleanup();
        const code = typeof err.data === 'object' && err.data !== null && 'code' in err.data ? err.data.code : null;
        const known = typeof code === 'string' ? code : null;
        reject(new BotConnectError(`${this.username}: connect_error ${known ?? err.message}`, known));
      };
      const cleanup = (): void => {
        clearTimeout(timer);
        socket.off('connect_error', onError);
        this.readyWaiters = this.readyWaiters.filter((w) => w !== onReady);
        this.cancelConnect = null;
      };
      socket.on('connect_error', onError);
      this.readyWaiters.push(onReady);
      this.cancelConnect = (): void => {
        cleanup();
        reject(new Error(`${this.username}: đã đóng trước khi vào thế giới`));
      };
    });
  }

  private later(ms: number, fn: () => void): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
  }

  private ping(): void {
    if (this.socket?.connected === true) this.socket.emit('time:ping', { clientTime: performance.now() });
  }

  private startPings(): void {
    for (let i = 0; i < TIME_PING_BURST; i += 1) this.later(i * PING_BURST_GAP_MS, () => this.ping());
    const every = setInterval(() => this.ping(), PING_INTERVAL_MS);
    this.timers.add(every);
  }

  private onMapEnter(socket: GameSocket, p: MapEnterPayload): void {
    this.phase = 'loading';
    this.mapId = p.mapId;
    this.instanceId = p.instanceId;
    this.x = p.spawn.x;
    socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck('map:ready', { mapId: p.mapId, instanceId: p.instanceId })
      .then((ack: unknown) => {
        const error = readAckError(ack);
        if (error !== null) {
          this.hooks.incident('ack_error', `map:ready ${error}`);
          return;
        }
        this.phase = 'active';
        for (const w of [...this.readyWaiters]) w();
      })
      .catch(() => this.hooks.incident('ack_error', 'map:ready quá hạn ack'));
  }

  private onSnapshot(s: WorldSnapshot): void {
    const self = s[2];
    this.x = self[0];
    if (!this.counting) return;
    this.snapshots += 1;
    if (self[2] !== 0 || self[3] !== 0) this.movingSnapshots += 1;
  }

  private bindEvents(socket: GameSocket): void {
    socket.on('session:welcome', (p) => {
      this.eid = p.you.eid;
      this.startPings();
    });
    socket.on('map:enter', (p) => this.onMapEnter(socket, p));
    socket.on('world:snapshot', (s) => this.onSnapshot(s));
    socket.on('kicked', (p) => this.hooks.incident('kicked', `${p.reason}: ${p.message}`));
    socket.on('error', (p) => this.hooks.socketError(p.code));
    socket.on('disconnect', (reason) => {
      this.phase = 'closed';
      this.stopTimers();
      if (!this.closing) this.hooks.incident('disconnect', reason);
    });
    socket.on('connect_error', (err) => {
      if (!this.closing) this.hooks.incident('connect_error', err.message);
    });
  }

  /** Gửi một bước `move:input [seq, buttons]` (chỉ khi ACTIVE). */
  sendInput(buttons: number): void {
    if (this.phase !== 'active' || this.socket === null) return;
    this.seq += 1;
    this.socket.emit('move:input', [this.seq, buttons]);
  }

  sendChat(text: string): void {
    if (this.phase !== 'active' || this.socket === null) return;
    this.chat.sent += 1;
    this.socket
      .timeout(ACK_TIMEOUT_MS)
      .emitWithAck('chat:send', { channel: 'map', text })
      .then((ack: unknown) => {
        const error = readAckError(ack);
        if (error === null) this.chat.ok += 1;
        else this.chat.rejected += 1;
      })
      .catch(() => {
        this.chat.rejected += 1;
      });
  }

  private stopTimers(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  /** Đóng chủ động (DISCONNECT của namespace, server lưu và gỡ nhân vật ngay, D-26); không tính là bị ngắt. */
  close(): void {
    this.closing = true;
    this.cancelConnect?.();
    this.stopTimers();
    this.socket?.disconnect();
    this.phase = 'closed';
  }
}

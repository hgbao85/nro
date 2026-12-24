// Socket game phía client (P1-41; PROTOCOL.md mục 2–5, 8; ARCHITECTURE.md mục 13). Giữ:
// - máy trạng thái `ConnectionState` (mục 13.1) và MỘT bộ hẹn nối lại (A-216, Socket.IO đặt `reconnection: false`)
//   theo lịch D-55 (reconnect-backoff.ts), mỗi lần thử mang hạn mở engine riêng (3 s ở lần theo mốc, còn lại 10 s);
// - cổng gameplay D-29: `move:input` chỉ đi sau ack `{ ok: true }` của `map:ready` cho `map:enter` mới nhất (A-231);
// - phản ứng theo `connect_error` (connect-error-policy.ts) và `kicked` (kick-policy.ts); `kicked`/`error` không tới game;
// - CONNECT watchdog 12 s tính từ lúc gửi gói CONNECT (connect-attempt.ts), xoá `sendBuffer` khi mất kết nối (AR-08),
//   `pagehide`/`pageshow` (D-26);
// - `chat:send` qua cùng cổng D-29, chờ ack có hạn, không tự gửi lại (chat-ack.ts).
// Không import socket.io-client: socket thật do `createSocket` (socket-factory.ts) tạo, test dùng bản giả.
import {
  C2S_PAYLOAD_SCHEMAS,
  ConnectErrorDataSchema,
  type HandshakeAuth,
  type MapReadyPayload,
  type ServerToClientEvents,
  type SessionWelcomePayload,
} from '@dw/shared';
import { sendChatWithAck } from './chat-ack';
import { ConnectAttempt, SOCKET_CONNECT_TIMEOUT_MS } from './connect-attempt';
import { ConnectFailureState } from './connect-error-policy';
import { GAME_SERVER_EVENTS, GameSocketChannels, readPayloadString } from './game-socket-channels';
import type { GameSocketDeps } from './game-socket-deps';
import type {
  ChatSendResult,
  CloseReason,
  ConnectionState,
  GameExit,
  GameIoSocket,
  GameServerEventName,
  GameSocketPort,
} from './game-socket-types';
import { buildHandshakeAuth } from './handshake-auth';
import { kickAction } from './kick-policy';
import { MapReadyTracker } from './map-ready-tracker';
import { ReconnectScheduler } from './reconnect-backoff';
import { validateServerPayload } from './s2c-validation';

export { CONNECT_WATCHDOG_MS, SOCKET_CONNECT_TIMEOUT_MS } from './connect-attempt';
export type { GameSocketDeps } from './game-socket-deps';
export { MAP_READY_RETRY_MS } from './map-ready-tracker';

const LIVE_STATES: ReadonlySet<ConnectionState> = new Set(['connecting', 'loading-map', 'active']);
const FINAL_STATES: ReadonlySet<ConnectionState> = new Set(['kicked', 'failed', 'closed']);

export class GameSocket implements GameSocketPort {
  /** Số event `error` đã nhận (debug). */
  errorsReceived = 0;
  private state: ConnectionState = 'idle';
  private readonly io: GameIoSocket;
  private readonly scheduler: ReconnectScheduler;
  private readonly ready: MapReadyTracker;
  private readonly attempt: ConnectAttempt;
  private readonly channels = new GameSocketChannels();
  private readonly failures = new ConnectFailureState();
  private gateOpen = false;
  private suspended = false;
  private closedBy: CloseReason | null = null;

  constructor(private readonly deps: GameSocketDeps) {
    this.io = deps.createSocket((cb) => this.attempt.provide(cb));
    this.attempt = new ConnectAttempt({
      io: this.io,
      timers: deps.timers,
      buildAuth: () => this.buildAuth(),
      onAuthFailed: (err) => {
        if (deps.onRefreshFailure(err) === 'transient') this.scheduleBackoff();
        else this.setState('closed');
      },
      // Refresh của lần thử tự xoá phiên (đổi tài khoản D-27, REFRESH_INVALID, ACCOUNT_BANNED): app đã đóng socket
      // ('account-cleared') trước khi lời từ chối tới, nhưng vẫn phải đổi màn theo đúng lỗi refresh (NT1-48).
      onStaleAuthFailed: (err) => {
        if (this.state === 'closed' && this.closedBy === 'account-cleared') deps.onRefreshFailure(err);
      },
      onTimeout: () => this.applyConnectError({ code: 'INTERNAL' }),
    });
    this.scheduler = new ReconnectScheduler(deps.timers, deps.random, deps.now, (ms) => this.startAttempt(ms));
    this.ready = new MapReadyTracker({
      io: this.io,
      timers: deps.timers,
      onAccepted: () => {
        this.setState('active');
        this.setGate(true);
      },
      onUnresolvedMismatch: (payload) => {
        if (deps.devValidate) console.error('[map:ready] MAP_MISMATCH không gỡ được', payload);
        this.close('leave');
        deps.onExit({ kind: 'protocol-fault' });
      },
    });
    for (const event of GAME_SERVER_EVENTS) this.io.on(event, (payload: unknown) => this.onGameEvent(event, payload));
    this.io.on('kicked', (payload: unknown) => this.onKicked(payload));
    this.io.on('error', (payload: unknown) => this.onServerError(payload));
    this.io.on('disconnect', (reason: unknown) => this.onDisconnect(typeof reason === 'string' ? reason : ''));
    this.io.on('connect_error', (err: unknown) => this.onConnectError(err));
  }

  get connection(): ConnectionState {
    return this.state;
  }

  get reconnectAttempt(): number {
    return this.scheduler.attempt;
  }

  on<K extends GameServerEventName>(event: K, handler: ServerToClientEvents[K]): () => void {
    return this.channels.on(event, handler);
  }

  onConnectionChange(fn: (state: ConnectionState, attempt: number) => void): () => void {
    return this.channels.onConnection(fn);
  }

  onGameplayGate(fn: (open: boolean) => void): () => void {
    return this.channels.onGate(fn);
  }

  canSendGameplay(): boolean {
    return this.gateOpen && this.io.connected;
  }

  sendInput(seq: number, buttons: number): boolean {
    if (!this.canSendGameplay()) return false;
    const input: [number, number] = [seq, buttons];
    if (this.deps.devValidate) C2S_PAYLOAD_SCHEMAS['move:input'].parse(input);
    this.io.emit('move:input', input);
    return true;
  }

  sendMapReady(payload: MapReadyPayload): void {
    if (this.deps.devValidate) C2S_PAYLOAD_SCHEMAS['map:ready'].parse(payload);
    this.ready.send(payload);
  }

  /** `chat:send` kênh bản đồ; cổng đóng → `OFFLINE` ngay, không emit (D-29). */
  sendChat(text: string): Promise<ChatSendResult> {
    return sendChatWithAck(this.io, () => this.canSendGameplay(), { channel: 'map', text }, this.deps.devValidate);
  }

  /** `time:ping` ở mọi trạng thái đã kết nối, kể cả lúc đang tải map (D-29). */
  sendPing(clientTime: number): void {
    if (!this.io.connected) return;
    const payload = { clientTime };
    if (this.deps.devValidate) C2S_PAYLOAD_SCHEMAS['time:ping'].parse(payload);
    this.io.emit('time:ping', payload);
  }

  /** idle | reconnecting | failed | closed → connecting (watchdog bật khi gửi gói CONNECT). */
  connect(): void {
    if (!LIVE_STATES.has(this.state)) this.startAttempt();
  }

  /**
   * Đóng chủ động (`client namespace disconnect`, D-26): rời màn Game, đăng xuất, `pagehide`, tab đổi tài khoản; mọi lý
   * do xử lý như nhau (server lưu và gỡ entity ngay). Gọi nhiều lần vô hại.
   */
  close(reason: CloseReason): void {
    this.suspended = false;
    if (this.state === 'closed') return;
    this.stopAll();
    this.closedBy = reason;
    this.setState('closed');
  }

  /** `pagehide`: ngắt ngay để server gỡ entity (D-26); nhớ lại để `pageshow` từ bfcache nối lại. */
  suspendForPageHide(): void {
    const running = !FINAL_STATES.has(this.state) && this.state !== 'idle';
    this.close('pagehide');
    this.suspended = running;
  }

  resumeAfterPageShow(): void {
    if (!this.suspended) return;
    this.suspended = false;
    this.connect();
  }

  /** Thử lại (`game-retry`, `reconnect-retry`): đếm lại từ đầu rồi nối ngay; lần thử đang chạy dở thì bỏ qua (A-341). */
  retryNow(): void {
    if (LIVE_STATES.has(this.state)) return;
    this.failures.reset();
    this.scheduler.reset();
    this.startAttempt();
  }

  /**
   * Auth của gói CONNECT. Refresh ép (sau `AUTH_*`) xong thì tắt cờ, kể cả khi lần thử đã bị bỏ trong lúc chờ (engine
   * đóng khi refresh chậm, QA-P1-14): lần thử sau dùng token vừa nhận, không xoay token thêm lần nữa.
   */
  private async buildAuth(): Promise<HandshakeAuth> {
    const forced = this.failures.forceRefresh;
    const auth = await buildHandshakeAuth(this.deps.characterId, this.deps.clientVersion, this.deps.auth, forced);
    if (forced) this.failures.forceRefresh = false;
    return auth;
  }

  /**
   * Mọi lần thử đi qua đây; chỉ lần do lịch hẹn theo mốc mới có hạn mở engine ngắn (D-55). Ghi lúc bắt đầu cho lịch, để
   * lần theo mốc kế không chạy dồn ngay sau một lần thử không do lịch hẹn (connect/pageshow, refresh rồi nối lại).
   */
  private startAttempt(openTimeoutMs: number = SOCKET_CONNECT_TIMEOUT_MS): void {
    this.closedBy = null;
    this.scheduler.cancel();
    this.scheduler.noteStart();
    this.setState('connecting');
    this.attempt.start(openTimeoutMs);
  }

  private onConnectError(err: unknown): void {
    if (this.state !== 'connecting') return;
    this.attempt.settle();
    const raw: unknown = typeof err === 'object' && err !== null ? (err as { data?: unknown }).data : undefined;
    const parsed = ConnectErrorDataSchema.safeParse(raw);
    if (!parsed.success) {
      this.scheduleBackoff(); // lỗi tầng transport (server tắt, mất mạng, hết hạn mở): không có mã
      return;
    }
    const { code, retryAfterMs } = parsed.data;
    this.applyConnectError(retryAfterMs === undefined ? { code } : { code, retryAfterMs });
  }

  private applyConnectError(data: { code: string; retryAfterMs?: number }): void {
    const action = this.failures.decide(data, this.deps.random);
    switch (action.kind) {
      case 'reload-for-version':
        if (this.deps.onVersionMismatch()) this.setState('closed');
        else this.exit({ kind: 'version-stuck' }, 'failed');
        return;
      case 'refresh-then-connect':
        this.startAttempt();
        return;
      case 'auth-lost':
        this.deps.auth.clearAccessToken();
        this.exit({ kind: 'logged-out' }, 'failed');
        return;
      case 'retry-after':
        this.scheduler.scheduleAfter(action.delayMs);
        this.setState('reconnecting');
        return;
      case 'retry-backoff':
        this.scheduleBackoff();
        return;
      case 'exit':
        this.exit(action.exit, 'failed');
    }
  }

  private scheduleBackoff(): void {
    this.scheduler.scheduleBackoff();
    this.setState('reconnecting');
  }

  private onGameEvent(event: GameServerEventName, payload: unknown): void {
    if (this.deps.devValidate) validateServerPayload(event, payload);
    if (event === 'session:welcome') this.onWelcome(payload as SessionWelcomePayload);
    else if (event === 'map:enter') this.onMapEnter();
    this.channels.dispatch(event, payload);
  }

  private onWelcome(p: SessionWelcomePayload): void {
    this.attempt.settle();
    this.failures.reset();
    this.scheduler.reset();
    this.setGate(false);
    this.deps.onWelcome(p);
    this.channels.notifyConnection(this.state, this.scheduler.attempt);
  }

  private onMapEnter(): void {
    this.ready.onMapEnter();
    this.setGate(false);
    this.setState('loading-map');
  }

  private onKicked(payload: unknown): void {
    if (this.deps.devValidate) validateServerPayload('kicked', payload);
    const reason = readPayloadString(payload, 'reason');
    this.failures.lastKick = reason;
    const action = kickAction(reason);
    if (action.kind === 'reconnect') {
      this.deps.onServerShutdownKick(); // SERVER_SHUTDOWN: `disconnect` theo sau sẽ hẹn nối lại (A-255)
      return;
    }
    if (action.clearToken) this.deps.auth.clearAccessToken();
    this.exit(action.exit, 'kicked');
  }

  /** `error` (PROTOCOL.md mục 5.16): chỉ đếm và ghi log ở DEV, không bao giờ hiện trong UI. */
  private onServerError(payload: unknown): void {
    this.errorsReceived += 1;
    if (!this.deps.devValidate) return;
    validateServerPayload('error', payload);
    console.warn('[socket error]', readPayloadString(payload, 'code'), readPayloadString(payload, 'event'));
  }

  private onDisconnect(reason: string): void {
    this.setGate(false);
    this.io.sendBuffer.length = 0; // không xả input cũ của kết nối trước khi nối lại (AR-08)
    this.ready.reset();
    if (reason === 'io client disconnect' || FINAL_STATES.has(this.state)) return;
    const kick = this.failures.lastKick;
    if (reason === 'io server disconnect' && kick !== null && kick !== 'SERVER_SHUTDOWN') return;
    this.attempt.invalidate();
    this.scheduleBackoff();
  }

  private exit(exit: GameExit, state: 'kicked' | 'failed'): void {
    this.stopAll();
    this.setState(state);
    this.deps.onExit(exit);
  }

  /** Huỷ mọi hẹn giờ, bỏ kết quả auth đang chờ, ngắt socket. */
  private stopAll(): void {
    this.scheduler.cancel();
    this.attempt.invalidate();
    this.ready.reset();
    this.suspended = false;
    this.setGate(false);
    this.io.disconnect();
    this.io.sendBuffer.length = 0;
  }

  private setState(next: ConnectionState): void {
    this.state = next;
    this.channels.notifyConnection(next, this.scheduler.attempt);
  }

  private setGate(open: boolean): void {
    if (this.gateOpen === open) return;
    this.gateOpen = open;
    this.channels.notifyGate(open);
  }
}

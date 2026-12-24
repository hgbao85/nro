// Kiểu của lớp socket game (P1-41, ARCHITECTURE.md mục 13): game/ chỉ import kiểu từ đây (`import type`), không import
// runtime của net/. `kicked` và `error` không bao giờ tới game: `GameSocket` tự xử lý (PROTOCOL.md mục 5.15, 5.16).
import type { ClientToServerEvents, ErrorCode, HandshakeAuth, MapReadyPayload, ServerToClientEvents } from '@dw/shared';

/** Trạng thái kết nối phía client (ARCHITECTURE.md mục 13.1); nằm trong `hud-store.connection` và `__DW_DEBUG__`. */
export type ConnectionState =
  'idle' | 'connecting' | 'loading-map' | 'active' | 'reconnecting' | 'kicked' | 'failed' | 'closed';

/** Event S→C mà game đăng ký được qua `GameSocketPort.on`. */
export type GameServerEventName = Exclude<keyof ServerToClientEvents, 'kicked' | 'error'>;

/** Lý do client chủ động đóng socket (`client namespace disconnect`, D-26). */
export type CloseReason = 'leave' | 'logout' | 'pagehide' | 'account-cleared';

/** Hàm `auth` của Socket.IO: gọi ở mỗi lần gửi gói CONNECT (PROTOCOL.md mục 2.4). */
export type AuthProvider = (cb: (auth: HandshakeAuth) => void) => void;

/** Kết quả gửi chat (PROTOCOL.md mục 5.5): mã của server, hoặc mã chỉ có ở client. */
export type ChatSendFailureCode = ErrorCode | 'OFFLINE' | 'TIMEOUT' | 'UNKNOWN';
export type ChatSendResult =
  { readonly ok: true } | { readonly ok: false; readonly code: ChatSendFailureCode; readonly retryAfterMs?: number };

export interface ChatSender {
  /** Chữ đã chuẩn hoá ở UI; cổng D-29 đóng → `OFFLINE` ngay, không emit. Không bao giờ tự gửi lại. */
  sendChat(text: string): Promise<ChatSendResult>;
}

/** Phần của `GameSocket` mà game (Phaser) và app dùng: nhận event, gửi input và chat qua cổng D-29. */
export interface GameSocketPort extends ChatSender {
  readonly connection: ConnectionState;
  readonly reconnectAttempt: number;
  /** Số event `error` đã nhận (chỉ để debug: `__DW_DEBUG__.socketErrors`); bản giả của test có thể bỏ trống. */
  readonly errorsReceived?: number;
  on<K extends GameServerEventName>(event: K, handler: ServerToClientEvents[K]): () => void;
  onConnectionChange(fn: (state: ConnectionState, attempt: number) => void): () => void;
  /** `true` chỉ sau ack `{ ok: true }` của `map:ready` cho `map:enter` mới nhất (D-29). */
  onGameplayGate(fn: (open: boolean) => void): () => void;
  canSendGameplay(): boolean;
  /** `false` (không gửi gì) khi cổng đóng hoặc mất kết nối. */
  sendInput(seq: number, buttons: number): boolean;
  /** Ack, gửi lại và hết hạn chờ xử lý bên trong (A-231). */
  sendMapReady(payload: MapReadyPayload): void;
}

/** Thông báo ở màn Chọn nhân vật khi rời màn Game (A-222). */
export type GameNoticeCode =
  | 'GAME_SERVER_FULL'
  | 'GAME_CHARACTER_MISSING'
  | 'KICKED_ELSEWHERE'
  | 'KICKED_VIOLATION'
  | 'KICKED_IDLE'
  | 'KICKED_CHARACTER_DELETED';

/** Cách rời màn Game (hoặc hiện khung lỗi trong màn Game); `app/game-exit.ts` định tuyến. */
export type GameExit =
  | { kind: 'logged-out' }
  | { kind: 'banned' }
  | { kind: 'maintenance' }
  | { kind: 'character-select'; notice: GameNoticeCode }
  | { kind: 'version-stuck' }
  | { kind: 'server-error' }
  /** `MAP_MISMATCH` không gỡ được (A-231). */
  | { kind: 'protocol-fault' };

/** Event C→S có hàm ack (PROTOCOL.md mục 3.2). */
export type AckEvent = 'map:ready' | 'chat:send';

/** Bề mặt tối thiểu của socket Socket.IO mà `GameSocket` dùng; bản thật ở socket-factory.ts, bản giả cho test. */
export interface GameIoSocket {
  readonly connected: boolean;
  /** Emit đệm trong lúc ngắt; `GameSocket` xoá khi mất kết nối (AR-08). */
  readonly sendBuffer: unknown[];
  /** Bắt đầu một lần thử; `openTimeoutMs` = hạn mở engine của riêng lần này (`timeout` của Manager, D-55). */
  connect(openTimeoutMs: number): void;
  disconnect(): void;
  on(event: string, fn: (...args: never[]) => void): void;
  off(event?: string): void;
  emit<K extends keyof ClientToServerEvents>(event: K, ...args: Parameters<ClientToServerEvents[K]>): void;
  /** Ack dạng callback (không `emitWithAck`) để ack chạy đúng thứ tự gói (PROTOCOL.md mục 5.8). */
  emitWithAckTimeout<E extends AckEvent>(
    event: E,
    payload: Parameters<ClientToServerEvents[E]>[0],
    timeoutMs: number,
    cb: (err: Error | null, res: unknown) => void,
  ): void;
}

/** Hẹn giờ tiêm được (fake timers trong test). */
export interface Timers {
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

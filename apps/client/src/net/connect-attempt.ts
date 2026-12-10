// Một lần thử kết nối socket game: hàm `auth` của gói CONNECT (token lấy mới mỗi lần, PROTOCOL.md mục 2.4) và
// CONNECT watchdog (A-216): quá CONNECT_WATCHDOG_MS mà chưa có `session:welcome` hay `connect_error` thì ngắt và báo
// như `INTERNAL`. Mỗi `start()`/`invalidate()` tăng thế hệ: kết quả auth hay watchdog của lần thử cũ bị bỏ.
import type { HandshakeAuth } from '@dw/shared';
import type { GameIoSocket, Timers } from './game-socket-types';

/** > HANDSHAKE_DEADLINE_MS 8 s của server + thời gian mạng. */
export const CONNECT_WATCHDOG_MS = 12_000;

export interface ConnectAttemptDeps {
  readonly io: Pick<GameIoSocket, 'connect' | 'disconnect'>;
  readonly timers: Timers;
  readonly buildAuth: () => Promise<HandshakeAuth>;
  /** Auth đã sẵn sàng, sắp gửi CONNECT. */
  readonly onAuthReady: () => void;
  /** Refresh lỗi: socket đã ngắt, KHÔNG gửi CONNECT với token rỗng. */
  readonly onAuthFailed: (err: unknown) => void;
  /**
   * Refresh lỗi nhưng lần thử đã bị bỏ trong lúc chờ (thường vì chính lần refresh đó xoá phiên của tab, làm app đóng
   * socket trước khi lời từ chối tới). Người gọi tự quyết có cần đổi màn theo lỗi hay không; không nối lại.
   */
  readonly onStaleAuthFailed?: (err: unknown) => void;
  /** Watchdog: socket đã ngắt. */
  readonly onTimeout: () => void;
}

export class ConnectAttempt {
  private gen = 0;
  private watchdog: number | null = null;

  constructor(private readonly deps: ConnectAttemptDeps) {}

  /** Bắt đầu lần thử mới: bật watchdog rồi `io.connect()` (Socket.IO gọi `provide` khi gửi CONNECT). */
  start(): void {
    this.invalidate();
    const gen = this.gen;
    this.watchdog = this.deps.timers.setTimeout(() => {
      this.watchdog = null;
      if (gen !== this.gen) return;
      this.gen += 1;
      this.deps.io.disconnect();
      this.deps.onTimeout();
    }, CONNECT_WATCHDOG_MS);
    this.deps.io.connect();
  }

  /** Hàm `auth` của Socket.IO. */
  provide(cb: (auth: HandshakeAuth) => void): void {
    const gen = this.gen;
    this.deps.buildAuth().then(
      (auth) => {
        if (gen !== this.gen) return;
        this.deps.onAuthReady();
        cb(auth);
      },
      (err: unknown) => {
        if (gen !== this.gen) {
          this.deps.onStaleAuthFailed?.(err);
          return;
        }
        this.invalidate();
        this.deps.io.disconnect();
        this.deps.onAuthFailed(err);
      },
    );
  }

  /** Server đã trả lời (`session:welcome` hoặc `connect_error`): tắt watchdog. */
  settle(): void {
    if (this.watchdog !== null) this.deps.timers.clearTimeout(this.watchdog);
    this.watchdog = null;
  }

  /** Bỏ lần thử hiện tại (mất kết nối, đóng, rời game). */
  invalidate(): void {
    this.gen += 1;
    this.settle();
  }
}

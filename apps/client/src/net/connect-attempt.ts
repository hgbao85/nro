// Một lần thử kết nối socket game: hàm `auth` của gói CONNECT (token lấy mới mỗi lần, PROTOCOL.md mục 2.4) và
// CONNECT watchdog (A-216): quá CONNECT_WATCHDOG_MS kể từ lúc gửi gói CONNECT mà chưa có `session:welcome` hay
// `connect_error` thì ngắt và báo như `INTERNAL`. Watchdog chỉ bật khi đã có token và sắp gửi CONNECT: thời gian chờ
// refresh (có thể rất lâu khi server quá tải, không bị client huỷ, QA-P1-14) không tính, nên refresh chậm không bao giờ
// thành `INTERNAL` hay khung "máy chủ gặp sự cố". Lúc chờ token, engine đóng (server hết `connectTimeout`, mất mạng)
// thì GameSocket hẹn backoff như mất transport; lần thử sau dùng chung lần refresh đang chạy (single-flight).
// Mỗi `start()`/`invalidate()` tăng thế hệ: kết quả auth hay watchdog của lần thử cũ bị bỏ.
// Trước khi gửi CONNECT chỉ có hạn mở engine của Manager (`start(openTimeoutMs)`, D-55): hết hạn → `connect_error`
// không mã (backoff như mất transport); hai hạn không chồng nhau vì Manager xoá hạn mở ngay khi engine mở.
import type { HandshakeAuth } from '@dw/shared';
import type { GameIoSocket, Timers } from './game-socket-types';

/** > HANDSHAKE_DEADLINE_MS 8 s của server + thời gian mạng; tính từ lúc gửi gói CONNECT. */
export const CONNECT_WATCHDOG_MS = 12_000;

/**
 * Hạn mở engine (TCP, WebSocket hoặc polling, tới gói open của engine.io) mặc định: lần đầu, Thử lại, refresh rồi nối
 * lại, `RATE_LIMITED`, lần thử sau các mốc. Lần thử theo mốc của D-55 dùng `RECONNECT_OPEN_TIMEOUT_MS` (3 s).
 */
export const SOCKET_CONNECT_TIMEOUT_MS = 10_000;

export interface ConnectAttemptDeps {
  readonly io: Pick<GameIoSocket, 'connect' | 'disconnect'>;
  readonly timers: Timers;
  readonly buildAuth: () => Promise<HandshakeAuth>;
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

  /**
   * Bắt đầu lần thử mới: `io.connect(openTimeoutMs)` với hạn mở engine của riêng lần này (Socket.IO gọi `provide` khi
   * engine đã mở, trước khi gửi CONNECT).
   */
  start(openTimeoutMs: number): void {
    this.invalidate();
    this.deps.io.connect(openTimeoutMs);
  }

  /** Hàm `auth` của Socket.IO: chờ token (không hạn), có token thì bật watchdog rồi gửi CONNECT. */
  provide(cb: (auth: HandshakeAuth) => void): void {
    const gen = this.gen;
    this.deps.buildAuth().then(
      (auth) => {
        if (gen !== this.gen) return;
        this.armWatchdog(gen);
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

  private armWatchdog(gen: number): void {
    this.settle();
    this.watchdog = this.deps.timers.setTimeout(() => {
      this.watchdog = null;
      if (gen !== this.gen) return;
      this.gen += 1;
      this.deps.io.disconnect();
      this.deps.onTimeout();
    }, CONNECT_WATCHDOG_MS);
  }
}

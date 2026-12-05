// Vòng `time:ping` (PROTOCOL.md mục 5.6): ngay sau `session:welcome` gửi dồn TIME_PING_BURST ping cách nhau
// PING_BURST_GAP_MS (0, 300, 600 ms) để đồng bộ nhanh, rồi mỗi PING_INTERVAL_MS tính từ ping cuối của đợt dồn. Số ping
// dồn chính là sức chứa bucket `time:ping` của server nên không bao giờ bị RATE_LIMITED. Dừng khi mất kết nối/đóng.
import { PING_BURST_GAP_MS, PING_INTERVAL_MS, TIME_PING_BURST } from '@dw/shared';
import type { Timers } from './game-socket-types';

export class PingLoop {
  private timer: number | null = null;

  /** `send(clientTime)` với `clientTime = now()` (performance.now()). */
  constructor(
    private readonly send: (clientTime: number) => void,
    private readonly timers: Timers,
    private readonly now: () => number,
  ) {}

  get running(): boolean {
    return this.timer !== null;
  }

  /** Bắt đầu lại từ đầu đợt dồn (mỗi `session:welcome`). */
  start(): void {
    this.stop();
    this.tick(1);
  }

  stop(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }

  /** Gửi ping thứ `n` (từ 1) rồi hẹn ping kế. */
  private tick(n: number): void {
    const delay = n < TIME_PING_BURST ? PING_BURST_GAP_MS : PING_INTERVAL_MS;
    this.timer = this.timers.setTimeout(() => this.tick(n + 1), delay); // hẹn trước: `send` gọi stop() vẫn dừng được
    this.send(this.now());
  }
}

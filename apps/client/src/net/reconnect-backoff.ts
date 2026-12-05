// Backoff tự nối lại của socket game (A-216, PROTOCOL.md mục 1.4, D-28). Client đặt `reconnection: false` cho
// Socket.IO; mọi lần nối lại đi qua MỘT bộ hẹn giờ ở đây. Lệch ngẫu nhiên chỉ lên trên:
//   lần n (từ 0) = min(RECONNECT_DELAY_MS × 2^n × (1 + r × RECONNECT_RANDOMIZATION_FACTOR), RECONNECT_DELAY_MAX_MS)
// → 1–1,5 s, 2–3 s, 4–6 s, 8–10 s, rồi 10 s: tối đa 8 lần trong 60 s đầu, 6 lần/phút khi ổn định (TC-P1-NET-08).
import { RECONNECT_DELAY_MAX_MS, RECONNECT_DELAY_MS, RECONNECT_RANDOMIZATION_FACTOR } from '@dw/shared';
import type { Timers } from './game-socket-types';

/** Số nguyên ms; `random()` trong [0, 1). */
export function backoffDelayMs(attempt: number, random: () => number): number {
  const exponent = Math.min(Math.max(0, Math.floor(attempt)), 30); // 2^30 đã vượt trần từ lâu
  const jitter = 1 + Math.min(Math.max(random(), 0), 1) * RECONNECT_RANDOMIZATION_FACTOR;
  return Math.round(Math.min(RECONNECT_DELAY_MS * 2 ** exponent * jitter, RECONNECT_DELAY_MAX_MS));
}

/** Một lần thử chờ duy nhất; hẹn mới thay hẹn cũ. */
export class ReconnectScheduler {
  private pending: number | null = null;
  private attempts = 0;

  constructor(
    private readonly timers: Timers,
    private readonly random: () => number,
    private readonly run: () => void,
  ) {}

  /** Số lần đã hẹn theo backoff kể từ lần `reset()` gần nhất. */
  get attempt(): number {
    return this.attempts;
  }

  get scheduled(): boolean {
    return this.pending !== null;
  }

  /** Hẹn lần thử kế theo backoff; tăng bộ đếm; trả độ trễ. */
  scheduleBackoff(): number {
    const delay = backoffDelayMs(this.attempts, this.random);
    this.attempts += 1;
    this.arm(delay);
    return delay;
  }

  /** `RATE_LIMITED`: hẹn sau `delayMs`, không tăng bộ đếm. */
  scheduleAfter(delayMs: number): void {
    this.arm(Math.max(0, delayMs));
  }

  cancel(): void {
    if (this.pending !== null) this.timers.clearTimeout(this.pending);
    this.pending = null;
  }

  /** Sau `session:welcome` hoặc bấm Thử lại: huỷ hẹn và đếm lại từ 0. */
  reset(): void {
    this.cancel();
    this.attempts = 0;
  }

  private arm(delayMs: number): void {
    this.cancel();
    this.pending = this.timers.setTimeout(() => {
      this.pending = null;
      this.run();
    }, delayMs);
  }
}

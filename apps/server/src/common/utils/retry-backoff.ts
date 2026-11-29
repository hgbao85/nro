// Hẹn chạy lại một tác vụ nền sau lỗi hạ tầng, độ trễ nhân đôi từ `baseMs` tới `maxMs`. Timer `unref` (không giữ tiến
// trình sống), mỗi lúc chỉ một lần hẹn; `stop()` khi tắt server thì không hẹn nữa.
export class RetryBackoff {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private delayMs: number;
  private stopped = false;

  constructor(
    private readonly baseMs: number,
    private readonly maxMs: number,
  ) {
    this.delayMs = baseMs;
  }

  /** Độ trễ của lần hẹn kế tiếp (để log). */
  get nextDelayMs(): number {
    return this.delayMs;
  }

  /** Hẹn `run` sau độ trễ hiện tại rồi gấp đôi độ trễ; đang có lần hẹn hoặc đã dừng thì bỏ qua. */
  schedule(run: () => void): void {
    if (this.stopped || this.timer !== null) return;
    const delay = this.delayMs;
    this.delayMs = Math.min(delay * 2, this.maxMs);
    this.timer = setTimeout(() => {
      this.timer = null;
      run();
    }, delay);
    this.timer.unref();
  }

  /** Tác vụ đã thành công: huỷ lần hẹn (nếu có), độ trễ về `baseMs`. */
  reset(): void {
    this.cancel();
    this.delayMs = this.baseMs;
  }

  stop(): void {
    this.stopped = true;
    this.cancel();
  }

  private cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}

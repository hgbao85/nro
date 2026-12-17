// Bộ hẹn bước 50 ms dùng chung cho mọi bot (P1-53): bám lịch tuyệt đối (start + k × 50 ms) nên trung bình đúng 20 bước/s
// dù bộ hẹn giờ của Windows chỉ chính xác khoảng 15,6 ms (R1-02); trễ nhiều thì chạy bù tối đa 3 bước một lần và bỏ phần
// còn lại (giống MAX_INPUTS_PER_TICK của server, D-35), để không dội một loạt input.
import { MAX_INPUTS_PER_TICK, TICK_MS } from '@dw/shared';

export const MAX_CATCH_UP_STEPS = MAX_INPUTS_PER_TICK;

export interface DueSteps {
  /** Số bước chạy ngay lần thức này. */
  run: number;
  /** Số bước bị bỏ vì trễ quá MAX_CATCH_UP_STEPS. */
  skipped: number;
}

/** Bước tới hạn sau `elapsedMs` khi đã xử lý (chạy hoặc bỏ) `done` bước. */
export function dueSteps(elapsedMs: number, done: number, stepMs = TICK_MS, maxCatchUp = MAX_CATCH_UP_STEPS): DueSteps {
  const due = Math.floor(elapsedMs / stepMs) - done;
  if (due <= 0) return { run: 0, skipped: 0 };
  const run = Math.min(due, maxCatchUp);
  return { run, skipped: due - run };
}

/** Thời gian chờ (ms) tới mốc bước kế tiếp. */
export function delayToNext(elapsedMs: number, done: number, stepMs = TICK_MS): number {
  return Math.max(0, (done + 1) * stepMs - elapsedMs);
}

/** Vòng lặp bước: gọi `onStep()` mỗi bước tới hạn. `now` mặc định `performance.now`. */
export class StepLoop {
  private timer: NodeJS.Timeout | null = null;
  private done = 0;
  private start = 0;
  skipped = 0;
  ran = 0;

  constructor(
    private readonly onStep: () => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  begin(): void {
    if (this.timer !== null) return;
    this.start = this.now();
    this.done = 0;
    this.schedule();
  }

  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    this.timer = setTimeout(() => this.wake(), delayToNext(this.now() - this.start, this.done));
  }

  private wake(): void {
    const due = dueSteps(this.now() - this.start, this.done);
    this.done += due.run + due.skipped;
    this.skipped += due.skipped;
    for (let i = 0; i < due.run; i += 1) {
      this.ran += 1;
      this.onStep();
    }
    if (this.timer !== null) this.schedule();
  }
}

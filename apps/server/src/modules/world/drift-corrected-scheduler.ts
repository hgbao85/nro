// Scheduler bù trôi của game loop (ARCHITECTURE.md mục 8.3, R1-02): hẹn từng tick theo mốc lý thuyết `nextAt` (cộng
// TICK_MS từ mốc, không từ "now") nên không trôi; trễ thì chạy dồn tối đa `maxCatchUp` tick mỗi lần thức; tụt quá
// `maxCatchUp` tick thì bỏ tick (tick vẫn cộng số tick bị bỏ để bám đồng hồ) và báo `onSkip(k, tick)`.
// `slotAtMs` truyền cho `runTick` là mốc lý thuyết của tick đó (A-195: `tickFloat` tuyến tính theo đồng hồ).
import { performance } from 'node:perf_hooks';
import { TICK_MS } from '@dw/shared';
import { MAX_CATCH_UP_TICKS } from './world.constants';

/** Đồng hồ + hẹn giờ của scheduler; test thay bằng bản giả (độ phân giải 15.6 ms, trễ ngẫu nhiên). */
export interface SchedulerClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

function isNodeTimeout(handle: unknown): handle is NodeJS.Timeout {
  return typeof handle === 'object' && handle !== null && 'hasRef' in handle;
}

/** `performance.now()` + `setTimeout(...).unref()` (timer không giữ tiến trình sống). */
export const realSchedulerClock: SchedulerClock = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms).unref(),
  clearTimeout: (handle) => {
    if (isNodeTimeout(handle)) clearTimeout(handle);
  },
};

export type RunTickFn = (tick: number, nowMs: number, slotAtMs: number) => void;
export type SkipFn = (skippedTicks: number, tick: number) => void;

export class DriftCorrectedScheduler {
  private handle: unknown = null;
  private nextAt = 0;
  private tickNo = 0;
  private isRunning = false;

  constructor(
    private readonly runTick: RunTickFn,
    private readonly onSkip: SkipFn,
    private readonly clock: SchedulerClock = realSchedulerClock,
    private readonly maxCatchUp: number = MAX_CATCH_UP_TICKS,
  ) {}

  get running(): boolean {
    return this.isRunning;
  }

  /** Số tick đã chạy + số tick bị bỏ (tick bám đồng hồ). */
  get tick(): number {
    return this.tickNo;
  }

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.nextAt = this.clock.now() + TICK_MS;
    this.arm();
  }

  /** Dừng sau tick hiện tại (tick chạy đồng bộ nên không bao giờ bị cắt giữa chừng). Gọi nhiều lần không sao. */
  stop(): void {
    this.isRunning = false;
    if (this.handle !== null) this.clock.clearTimeout(this.handle);
    this.handle = null;
  }

  private arm(): void {
    const delay = Math.max(0, this.nextAt - this.clock.now());
    this.handle = this.clock.setTimeout(this.fire, delay);
  }

  private readonly fire = (): void => {
    this.handle = null;
    if (!this.isRunning) return;
    let ran = 0;
    while (this.isRunning && this.clock.now() >= this.nextAt && ran < this.maxCatchUp) {
      this.tickNo += 1;
      const slotAtMs = this.nextAt;
      this.runTick(this.tickNo, this.clock.now(), slotAtMs);
      this.nextAt += TICK_MS; // cộng từ mốc lý thuyết, không cộng từ "now" → không trôi
      ran += 1;
    }
    if (!this.isRunning) return;
    const behind = this.clock.now() - this.nextAt;
    if (behind >= this.maxCatchUp * TICK_MS) {
      const skipped = Math.floor(behind / TICK_MS); // treo lâu (GC, debugger): bỏ tick, không dồn vô hạn
      this.nextAt += skipped * TICK_MS;
      this.tickNo += skipped;
      this.onSkip(skipped, this.tickNo);
    }
    this.arm();
  };
}

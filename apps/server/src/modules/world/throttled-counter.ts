// Bộ đếm có giới hạn tần suất log (A-207): dùng cho `tick.slow`, `tick.overrun` (GameLoopService) và
// `world.grace_listener_failed` (LifecyclePhase), để một lỗi lặp lại mỗi tick không làm ngập log.
import { TICK_SLOW_LOG_MIN_INTERVAL_MS } from './world.constants';

/** Ghi log tối đa 1 dòng mỗi TICK_SLOW_LOG_MIN_INTERVAL_MS, kèm số lần dồn từ dòng trước. */
export class ThrottledCounter {
  private count = 0;
  private lastLogAt = Number.NEGATIVE_INFINITY;

  hit(nowMs: number): number | null {
    this.count += 1;
    if (nowMs - this.lastLogAt < TICK_SLOW_LOG_MIN_INTERVAL_MS) return null;
    const count = this.count;
    this.count = 0;
    this.lastLogAt = nowMs;
    return count;
  }
}

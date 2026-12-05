// A-216, TC-P1-NET-08: lệch ngẫu nhiên chỉ lên trên; ≤ 8 lần thử trong 60 s đầu và 6 lần/phút khi ổn định với mọi
// giá trị ngẫu nhiên; một hẹn duy nhất; RATE_LIMITED không tăng bộ đếm; reset sau welcome.
import { RECONNECT_DELAY_MAX_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { backoffDelayMs, ReconnectScheduler } from './reconnect-backoff';
import { ManualTimers } from './testing/manual-timers';

describe('backoffDelayMs', () => {
  it.each([
    [0, 1_000, 1_500],
    [1, 2_000, 3_000],
    [2, 4_000, 6_000],
    [3, 8_000, 10_000],
    [4, 10_000, 10_000],
    [20, 10_000, 10_000],
  ])('lần %i: trong [%i, %i] ms, số nguyên', (attempt, min, max) => {
    for (const r of [0, 0.25, 0.5, 0.75, 0.999]) {
      const delay = backoffDelayMs(attempt, () => r);
      expect(delay).toBeGreaterThanOrEqual(min);
      expect(delay).toBeLessThanOrEqual(max);
      expect(Number.isInteger(delay)).toBe(true);
    }
    expect(backoffDelayMs(attempt, () => 0)).toBe(min);
  });

  it('không bao giờ vượt trần', () => {
    expect(backoffDelayMs(1_000, () => 0.999)).toBe(RECONNECT_DELAY_MAX_MS);
  });
});

/** Server tắt hẳn: mỗi lần thử thất bại ngay rồi hẹn lần kế. Trả số lần thử trong `windowMs`. */
function attemptsWhileDown(random: () => number, windowMs: number): { count: number; timers: ManualTimers } {
  const timers = new ManualTimers();
  let count = 0;
  const scheduler: ReconnectScheduler = new ReconnectScheduler(timers, random, () => {
    count += 1;
    scheduler.scheduleBackoff();
  });
  scheduler.scheduleBackoff();
  timers.advance(windowMs);
  return { count, timers };
}

describe('ReconnectScheduler', () => {
  it.each([0, 0.5, 0.999])('random %s: ≤ 8 lần trong 60 s đầu, 6 lần/phút sau đó, ≤ 14 lần trong 120 s', (r) => {
    expect(attemptsWhileDown(() => r, 60_000).count).toBeLessThanOrEqual(8);
    const { count } = attemptsWhileDown(() => r, 120_000);
    expect(count).toBeLessThanOrEqual(14);
    const steady = attemptsWhileDown(() => r, 180_000).count - attemptsWhileDown(() => r, 120_000).count;
    expect(steady).toBe(6);
  });

  it('chỉ một hẹn: hẹn mới thay hẹn cũ', () => {
    const timers = new ManualTimers();
    let runs = 0;
    const scheduler = new ReconnectScheduler(
      timers,
      () => 0,
      () => (runs += 1),
    );
    expect(scheduler.scheduleBackoff()).toBe(1_000);
    expect(scheduler.scheduleBackoff()).toBe(2_000);
    expect(timers.pending).toBe(1);
    expect(scheduler.attempt).toBe(2);
    timers.advance(5_000);
    expect(runs).toBe(1);
    expect(scheduler.scheduled).toBe(false);
  });

  it('scheduleAfter (RATE_LIMITED) không tăng bộ đếm; cancel huỷ hẹn', () => {
    const timers = new ManualTimers();
    let runs = 0;
    const scheduler = new ReconnectScheduler(
      timers,
      () => 0,
      () => (runs += 1),
    );
    scheduler.scheduleAfter(3_200);
    expect(scheduler.attempt).toBe(0);
    timers.advance(3_199);
    expect(runs).toBe(0);
    timers.advance(1);
    expect(runs).toBe(1);
    scheduler.scheduleAfter(100);
    scheduler.cancel();
    timers.advance(1_000);
    expect(runs).toBe(1);
  });

  it('reset: huỷ hẹn và đếm lại từ lần 0', () => {
    const timers = new ManualTimers();
    const scheduler = new ReconnectScheduler(
      timers,
      () => 0,
      () => undefined,
    );
    scheduler.scheduleBackoff();
    scheduler.scheduleBackoff();
    scheduler.scheduleBackoff();
    scheduler.reset();
    expect(scheduler.attempt).toBe(0);
    expect(timers.pending).toBe(0);
    expect(scheduler.scheduleBackoff()).toBe(1_000);
  });
});

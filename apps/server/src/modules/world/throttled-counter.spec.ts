import { describe, expect, it } from 'vitest';
import { ThrottledCounter } from './throttled-counter';
import { TICK_SLOW_LOG_MIN_INTERVAL_MS } from './world.constants';

describe('ThrottledCounter (A-207)', () => {
  it('lần đầu báo ngay với count 1; trong khoảng chặn thì dồn; hết khoảng thì báo kèm số đã dồn', () => {
    const c = new ThrottledCounter();
    expect(c.hit(0)).toBe(1);
    expect(c.hit(10)).toBeNull();
    expect(c.hit(500)).toBeNull();
    expect(c.hit(TICK_SLOW_LOG_MIN_INTERVAL_MS - 1)).toBeNull();
    expect(c.hit(TICK_SLOW_LOG_MIN_INTERVAL_MS)).toBe(4);
    expect(c.hit(TICK_SLOW_LOG_MIN_INTERVAL_MS + 1)).toBeNull();
    expect(c.hit(5 * TICK_SLOW_LOG_MIN_INTERVAL_MS)).toBe(2);
  });

  it('≤ 1 báo cáo mỗi khoảng khi bị gọi mỗi tick', () => {
    const c = new ThrottledCounter();
    const reports: number[] = [];
    for (let t = 0; t < 5_000; t += 50) {
      const n = c.hit(t);
      if (n !== null) reports.push(n);
    }
    expect(reports).toEqual([1, 20, 20, 20, 20]);
    expect(reports.reduce((a, b) => a + b, 0)).toBe(81);
  });
});

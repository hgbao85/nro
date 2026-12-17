import { describe, expect, it } from 'vitest';
import { consecutiveWindows, KB, p99WithinLimit, percentile, relDiff, summarize } from './stats';
import { totals } from './testing/fixtures';

/** p99 nearest-rank thật của `ran` tick trong đó `slow` tick dài 30 ms, còn lại 5 ms. */
function trueP99(ran: number, slow: number): number {
  const values = [...Array.from({ length: ran - slow }, () => 5), ...Array.from({ length: slow }, () => 30)];
  return percentile(values, 99) ?? 0;
}

describe('stats', () => {
  it('percentile nearest-rank như percentileOf của server', () => {
    expect(percentile([], 50)).toBeNull();
    expect(percentile([5], 99)).toBe(5);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([4, 1, 3, 2], 75)).toBe(3);
    expect(percentile([1, 2, 3, 4], 100)).toBe(4);
  });

  it('luật p99 từ số tick chậm khớp p99 thật ở mọi biên floor', () => {
    for (const ran of [1, 99, 100, 101, 199, 200, 6000, 6099, 6100]) {
      for (let slow = 0; slow <= Math.min(ran, Math.floor(ran / 100) + 2); slow += 1) {
        expect(p99WithinLimit(ran, slow)).toBe(trueP99(ran, slow) <= 25);
      }
    }
    expect(p99WithinLimit(6000, 60)).toBe(true);
    expect(p99WithinLimit(6000, 61)).toBe(false);
  });

  it('relDiff đối xứng, 0 khi hai số bằng 0', () => {
    expect(relDiff(0, 0)).toBe(0);
    expect(relDiff(100, 95)).toBeCloseTo(0.05);
    expect(relDiff(95, 100)).toBeCloseTo(0.05);
    expect(KB).toBe(1024);
  });

  it('summarize', () => {
    expect(summarize([])).toEqual({ count: 0, min: null, p05: null, p50: null, p95: null, max: null, mean: null });
    expect(summarize([3, 1, 2])).toEqual({ count: 3, min: 1, p05: 1, p50: 2, p95: 3, max: 3, mean: 2 });
  });

  it('consecutiveWindows: cửa sổ ≥ 10 s liên tiếp theo đồng hồ server, bỏ phần cuối ngắn', () => {
    const samples = Array.from({ length: 26 }, (_, i) => ({
      totals: totals({ monoMs: i * 1000, ticksRan: i * 20, ticksSlow: i === 25 ? 1 : 0 }),
    }));
    const windows = consecutiveWindows(samples, 10_000);
    expect(windows).toHaveLength(2);
    expect(windows.map((w) => w.windowMs)).toEqual([10_000, 10_000]);
    expect(windows.every((w) => w.tickHz === 20)).toBe(true);
    expect(consecutiveWindows([], 10_000)).toEqual([]);
  });
});

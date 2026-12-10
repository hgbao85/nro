// Histogram (C4.3): min/max/mean/over chính xác, phân vị sai số ≤ một bin, giá trị ngoài khoảng kẹp vào bin biên,
// bản tóm tắt được giữ tới lần add kế tiếp.
import { describe, expect, it } from 'vitest';
import { Histogram } from './histogram';

describe('Histogram', () => {
  it('rỗng: count 0, mọi số null, over 0', () => {
    expect(new Histogram(0, 10, 1).distribution()).toEqual({
      count: 0,
      min: null,
      max: null,
      mean: null,
      p05: null,
      p50: null,
      p95: null,
      over: 0,
    });
  });

  it('min/max/mean/over chính xác; phân vị trong một bin', () => {
    const h = new Histogram(0, 200, 0.25);
    const values: number[] = [];
    for (let i = 0; i < 1_000; i++) values.push(((i * 37) % 100) + 0.123);
    for (const v of values) h.add(v, v > 90);
    const d = h.distribution();
    const sorted = [...values].sort((a, b) => a - b);
    const exact = (q: number): number => sorted[Math.ceil(q * sorted.length) - 1] ?? Number.NaN;
    expect(d.count).toBe(1_000);
    expect(d.min).toBe(sorted[0]);
    expect(d.max).toBe(sorted.at(-1));
    expect(d.mean).toBeCloseTo(values.reduce((a, b) => a + b, 0) / values.length, 9);
    expect(d.over).toBe(values.filter((v) => v > 90).length);
    for (const [q, p] of [
      [0.05, d.p05],
      [0.5, d.p50],
      [0.95, d.p95],
    ] as const) {
      expect(Math.abs((p ?? Number.NaN) - exact(q))).toBeLessThanOrEqual(0.25);
    }
  });

  it('giá trị ngoài khoảng: phân vị kẹp trong [min, max] thật; NaN/Infinity bị bỏ', () => {
    const h = new Histogram(0, 10, 1);
    h.add(-5);
    h.add(50, true);
    h.add(Number.NaN);
    h.add(Number.POSITIVE_INFINITY);
    const d = h.distribution();
    expect(d).toMatchObject({ count: 2, min: -5, max: 50, over: 1 });
    expect(d.p05).toBe(0.5); // bin đầu
    expect(d.p95).toBe(9.5); // bin cuối
    const one = new Histogram(0, 10, 1);
    one.add(3.1);
    expect(one.distribution()).toMatchObject({ p05: 3.1, p50: 3.1, p95: 3.1 }); // giữa bin (3,5) kẹp về max thật
  });

  it('bản tóm tắt dùng lại tới lần add kế tiếp', () => {
    const h = new Histogram(0, 10, 1);
    h.add(1);
    const a = h.distribution();
    expect(h.distribution()).toBe(a);
    h.add(2);
    expect(h.distribution()).not.toBe(a);
    expect(h.distribution().count).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import { createRng, mixSeed } from './rng';

const take = (seed: number, n: number): number[] => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe('rng', () => {
  it('cùng seed → cùng chuỗi; giá trị trong [0, 1)', () => {
    const a = take(42, 1000);
    expect(take(42, 1000)).toEqual(a);
    expect(a.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('mỗi bot một luồng khác nhau, tất định theo (seed, chỉ số)', () => {
    const seeds = Array.from({ length: 30 }, (_, i) => mixSeed(1, i + 1));
    expect(new Set(seeds).size).toBe(30);
    expect(mixSeed(1, 5)).toBe(seeds[4]);
    expect(mixSeed(2, 5)).not.toBe(mixSeed(1, 5));
    expect(take(seeds[0] ?? 0, 5)).not.toEqual(take(seeds[1] ?? 0, 5));
  });

  it('int, range, chance trong khoảng và phân bố gần đều', () => {
    const rng = createRng(7);
    const counts = [0, 0, 0, 0];
    let hits = 0;
    for (let i = 0; i < 40_000; i += 1) {
      const v = rng.int(0, 3);
      counts[v] = (counts[v] ?? 0) + 1;
      const r = rng.range(10, 20);
      expect(r >= 10 && r < 20).toBe(true);
      if (rng.chance(0.25)) hits += 1;
    }
    for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(500);
    expect(Math.abs(hits - 10_000)).toBeLessThan(500);
  });
});

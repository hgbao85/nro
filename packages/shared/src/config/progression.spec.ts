import { describe, expect, it } from 'vitest';
import { expBarRatio, expThreshold, expToNextForExp, levelForExp, MAX_LEVEL, progressionForExp } from './progression';

describe('expThreshold (D-37)', () => {
  it('50 × n × (n − 1)', () => {
    expect(expThreshold(1)).toBe(0n);
    expect(expThreshold(2)).toBe(100n); // cấp 2 cần 100 EXP
    expect(expThreshold(3)).toBe(300n);
    expect(expThreshold(10)).toBe(4500n);
    expect(expThreshold(MAX_LEVEL)).toBe(495000n);
    expect(MAX_LEVEL).toBe(100);
  });

  it('ngoài 1..100 hoặc không nguyên thì ném lỗi', () => {
    expect(() => expThreshold(0)).toThrow(RangeError);
    expect(() => expThreshold(101)).toThrow(RangeError);
    expect(() => expThreshold(1.5)).toThrow(RangeError);
    expect(() => expThreshold(Number.NaN)).toThrow(RangeError);
  });
});

describe('levelForExp / expToNextForExp (PROTOCOL.md mục 5.13)', () => {
  it.each<[bigint, number, bigint]>([
    [0n, 1, 100n],
    [99n, 1, 100n],
    [100n, 2, 300n],
    [299n, 2, 300n],
    [300n, 3, 600n],
    [494999n, 99, 495000n],
  ])('exp %s → cấp %i, expToNext %s', (exp, level, next) => {
    expect(levelForExp(exp)).toBe(level);
    expect(expToNextForExp(exp)).toBe(next);
    expect(progressionForExp(exp)).toEqual({ level, expToNext: next });
  });

  it('cấp tối đa: expToNext = exp', () => {
    expect(levelForExp(495000n)).toBe(MAX_LEVEL);
    expect(expToNextForExp(495000n)).toBe(495000n);
    const huge = 9_223_372_036_854_775_807n;
    expect(levelForExp(huge)).toBe(MAX_LEVEL);
    expect(expToNextForExp(huge)).toBe(huge);
  });

  it('exp âm coi như cấp 1', () => {
    expect(levelForExp(-5n)).toBe(1);
  });

  it('khớp từng ngưỡng của cả bảng', () => {
    for (let n = 2; n <= MAX_LEVEL; n++) {
      expect(levelForExp(expThreshold(n))).toBe(n);
      expect(levelForExp(expThreshold(n) - 1n)).toBe(n - 1);
    }
  });
});

describe('expBarRatio', () => {
  it('(exp − ngưỡng cấp) / (expToNext − ngưỡng cấp), kẹp 0..1', () => {
    expect(expBarRatio(1, 0n, 100n)).toBe(0);
    expect(expBarRatio(1, 50n, 100n)).toBe(0.5);
    expect(expBarRatio(2, 200n, 300n)).toBe(0.5);
    expect(expBarRatio(2, 50n, 300n)).toBe(0);
    expect(expBarRatio(2, 400n, 300n)).toBe(1);
  });

  it('cấp tối đa hoặc mẫu số ≤ 0 thì thanh đầy', () => {
    expect(expBarRatio(MAX_LEVEL, 495000n, 495000n)).toBe(1);
    expect(expBarRatio(5, 2000n, 1000n)).toBe(1);
  });
});

import { deriveStats, MAX_LEVEL } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { computeVitals } from './dev-stats-patch';

const human = { race: 'HUMAN' as const, hp: 50, ki: 40, exp: 120n };

describe('computeVitals (D-16, D-37)', () => {
  it('hp vượt max bị kẹp về hpMax của tộc; ki vượt max kẹp về kiMax', () => {
    const { hpMax, kiMax } = deriveStats('HUMAN');
    const r = computeVitals(human, { hp: hpMax + 1000, ki: kiMax + 5 });
    expect(r.hp).toBe(hpMax);
    expect(r.ki).toBe(kiMax);
  });

  it('hp = 0 hợp lệ', () => {
    expect(computeVitals(human, { hp: 0 }).hp).toBe(0);
  });

  it("exp '300' → cấp 3 theo bảng EXP", () => {
    const r = computeVitals(human, { exp: '300' });
    expect(r.exp).toBe(300n);
    expect(r.level).toBe(3);
  });

  it('exp 99/100 → cấp 1/2; exp rất lớn → MAX_LEVEL', () => {
    expect(computeVitals(human, { exp: '99' }).level).toBe(1);
    expect(computeVitals(human, { exp: '100' }).level).toBe(2);
    expect(computeVitals(human, { exp: '9223372036854775807' }).level).toBe(MAX_LEVEL);
  });

  it('trường không gửi giữ nguyên; cấp luôn tính từ exp hiện tại', () => {
    const r = computeVitals(human, { ki: 3 });
    expect(r).toEqual({ hp: 50, ki: 3, exp: 120n, level: 2 });
  });

  it('kẹp theo tộc của nhân vật (tộc khác có max khác)', () => {
    for (const race of ['HUMAN', 'SPIRIT', 'BLOOD'] as const) {
      const { hpMax } = deriveStats(race);
      expect(computeVitals({ race, hp: 1, ki: 1, exp: 0n }, { hp: 2_000_000_000 }).hp).toBe(hpMax);
    }
  });
});

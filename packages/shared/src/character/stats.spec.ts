import { describe, expect, it } from 'vitest';
import { RACE_IDS } from '../race/appearance-options';
import { RACES } from '../race/races';
import { clampVital, deriveStats, starterVitals, toPlayerStatsPayload } from './stats';

describe('deriveStats', () => {
  it('GĐ1 bằng chỉ số gốc của tộc (MASTER_SPEC.md Phần 4.1)', () => {
    expect(deriveStats('HUMAN')).toEqual({ hpMax: 200, kiMax: 200, atk: 20, def: 10, critBp: 300, dodgeBp: 300 });
    expect(deriveStats('SPIRIT')).toEqual({ hpMax: 180, kiMax: 280, atk: 16, def: 9, critBp: 200, dodgeBp: 400 });
    expect(deriveStats('BLOOD')).toEqual({ hpMax: 170, kiMax: 180, atk: 26, def: 8, critBp: 500, dodgeBp: 200 });
  });

  it('HP/KI khởi đầu đầy', () => {
    for (const id of RACE_IDS) {
      expect(starterVitals(id)).toEqual({ hp: RACES[id].baseStats.hp, ki: RACES[id].baseStats.ki });
    }
  });
});

describe('clampVital', () => {
  it('kẹp về số nguyên trong [0, max]', () => {
    expect(clampVital(150, 200)).toBe(150);
    expect(clampVital(250, 200)).toBe(200);
    expect(clampVital(-3, 200)).toBe(0);
    expect(clampVital(12.7, 200)).toBe(12);
    expect(clampVital(Number.POSITIVE_INFINITY, 200)).toBe(200);
    expect(clampVital(Number.NaN, 200)).toBe(0);
  });
});

describe('toPlayerStatsPayload (PROTOCOL.md mục 5.13)', () => {
  const zero = { exp: 0n, power: 0n, potential: 0n, gold: 0n };

  it('khớp ví dụ của PROTOCOL cho nhân vật Nhân Tộc mới', () => {
    expect(toPlayerStatsPayload({ race: 'HUMAN', hp: 200, ki: 200, ...zero })).toEqual({
      hp: 200,
      hpMax: 200,
      ki: 200,
      kiMax: 200,
      exp: '0',
      expToNext: '100',
      level: 1,
      power: '0',
      potential: '0',
      gold: '0',
    });
  });

  it('level/expToNext suy ra từ exp; BigInt dạng chuỗi; HP/KI bị kẹp', () => {
    const p = toPlayerStatsPayload({
      race: 'SPIRIT',
      hp: 999,
      ki: -1,
      exp: 300n,
      power: 12_345_678_901_234_567n,
      potential: 5n,
      gold: 0n,
    });
    expect(p).toMatchObject({ hp: 180, hpMax: 180, ki: 0, kiMax: 280, level: 3, exp: '300', expToNext: '600' });
    expect(p.power).toBe('12345678901234567');
  });

  it('cấp tối đa gửi expToNext = exp', () => {
    const p = toPlayerStatsPayload({ race: 'BLOOD', hp: 1, ki: 1, ...zero, exp: 600000n });
    expect(p.level).toBe(100);
    expect(p.expToNext).toBe('600000');
  });
});

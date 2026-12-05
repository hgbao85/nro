import { describe, expect, it } from 'vitest';
import { CHARACTER_PLAY_SELECT, toDbFacing, toWireFacing } from './character-runtime';

describe('character-runtime', () => {
  it('đổi hướng mặt DB ↔ dây', () => {
    expect(toWireFacing('LEFT')).toBe('left');
    expect(toWireFacing('RIGHT')).toBe('right');
    expect(toDbFacing(true)).toBe('LEFT');
    expect(toDbFacing(false)).toBe('RIGHT');
    expect(toWireFacing(toDbFacing(true))).toBe('left');
    expect(toWireFacing(toDbFacing(false))).toBe('right');
  });

  it('CHARACTER_PLAY_SELECT đủ cột dựng entity, không có cột bí mật hay cột chỉ DB sở hữu ngoài gold', () => {
    const keys = Object.keys(CHARACTER_PLAY_SELECT).sort();
    expect(keys).toEqual(
      [
        'id',
        'accountId',
        'name',
        'race',
        'appearance',
        'level',
        'exp',
        'power',
        'potential',
        'gold',
        'hp',
        'ki',
        'hpPoints',
        'kiPoints',
        'atkPoints',
        'defPoints',
        'mapId',
        'posX',
        'posY',
        'facing',
        'playTimeSec',
      ].sort(),
    );
    expect(keys).not.toContain('gems');
    expect(keys).not.toContain('deletedAt');
    expect(keys).not.toContain('version');
  });
});

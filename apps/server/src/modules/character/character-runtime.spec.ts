import { describe, expect, it } from 'vitest';
import {
  CHARACTER_PLAY_SELECT,
  type CharacterRuntimeSnapshot,
  runtimeSnapshotLogFields,
  toDbFacing,
  toWireFacing,
} from './character-runtime';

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

  it('runtimeSnapshotLogFields: đủ cột RAM sở hữu, toạ độ tên x/y, cấp tên charLevel, bigint thành chuỗi', () => {
    const snap: CharacterRuntimeSnapshot = {
      characterId: '00000000-0000-4000-8000-000000000001',
      mapId: 'windy_meadow',
      posX: 1234.56,
      posY: 512,
      facing: 'LEFT',
      hp: 90,
      ki: 40,
      level: 3,
      exp: 9_007_199_254_740_993n,
      power: 12n,
      potential: 0n,
      hpPoints: 1,
      kiPoints: 2,
      atkPoints: 3,
      defPoints: 4,
      playTimeSec: 75,
    };
    const fields = runtimeSnapshotLogFields(snap);
    expect(fields).toEqual({
      characterId: snap.characterId,
      mapId: 'windy_meadow',
      x: 1234.56,
      y: 512,
      facing: 'LEFT',
      hp: 90,
      ki: 40,
      charLevel: 3,
      exp: '9007199254740993',
      power: '12',
      potential: '0',
      hpPoints: 1,
      kiPoints: 2,
      atkPoints: 3,
      defPoints: 4,
      playTimeSec: 75,
    });
    expect(Object.values(fields).every((v) => typeof v === 'string' || typeof v === 'number')).toBe(true);
    expect(fields).not.toHaveProperty('level'); // khoá `level` là mức log của pino
    expect(() => JSON.stringify(fields)).not.toThrow();
    expect(fields).not.toHaveProperty('posX');
    expect(fields).not.toHaveProperty('gold');
  });
});

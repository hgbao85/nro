import { DEFAULT_MAP_ID, type Race, RACES } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { readMapSources } from '../map';
import { buildStarterCharacter } from './character-factory';
import { loadStarterSpawn, starterSpawn } from './starter-spawn';

const ACCOUNT_ID = '6f1c0000-0000-4000-8000-000000000001';
const SPAWN = { mapId: DEFAULT_MAP_ID, x: 100, y: 512, facing: 'RIGHT' } as const;

describe('starterSpawn (DATABASE.md mục 4.2, A-81)', () => {
  it('spawn default của dawn_village, nạp từ file map dùng chung; gọi lại trả cùng đối tượng', () => {
    const spawn = starterSpawn();
    expect(spawn.mapId).toBe('dawn_village');
    expect(Number.isInteger(spawn.x) && Number.isInteger(spawn.y)).toBe(true);
    expect(['LEFT', 'RIGHT']).toContain(spawn.facing);
    expect(starterSpawn()).toBe(spawn);
  });

  it('map hỏng → throw, không có giá trị dự phòng', () => {
    const sources = readMapSources().map((s) => (s.mapId === DEFAULT_MAP_ID ? { ...s, json: { broken: true } } : s));
    expect(() => loadStarterSpawn(sources)).toThrow();
  });
});

describe('buildStarterCharacter (D-15, D-40)', () => {
  const appearance = { gender: 'FEMALE', hairStyle: 3, hairColor: 2, outfitColor: 1 } as const;

  it.each(['HUMAN', 'SPIRIT', 'BLOOD'] as const)(
    '%s: HP/KI đầy theo races.ts, cấp 1, ở spawn khởi đầu',
    (race: Race) => {
      const data = buildStarterCharacter(
        { accountId: ACCOUNT_ID, name: 'Lá_Xanh', nameNormalized: 'lá_xanh', race, appearance },
        SPAWN,
      );
      expect(data).toEqual({
        accountId: ACCOUNT_ID,
        name: 'Lá_Xanh',
        nameNormalized: 'lá_xanh',
        race,
        appearance: { v: 1, ...appearance },
        level: 1,
        exp: 0n,
        hp: RACES[race].baseStats.hp,
        ki: RACES[race].baseStats.ki,
        mapId: 'dawn_village',
        posX: 100,
        posY: 512,
        facing: 'RIGHT',
      });
    },
  );

  it('nam và nữ cùng tộc có cùng chỉ số; mặc định dùng spawn của map khởi đầu', () => {
    const base = { accountId: ACCOUNT_ID, name: 'Abc', nameNormalized: 'abc', race: 'BLOOD' as const };
    const male = buildStarterCharacter({ ...base, appearance: { ...appearance, gender: 'MALE' } });
    const female = buildStarterCharacter({ ...base, appearance });
    expect([male.hp, male.ki, male.level]).toEqual([female.hp, female.ki, female.level]);
    expect([male.posX, male.posY]).toEqual([starterSpawn().x, starterSpawn().y]);
  });

  it('appearance sai dạng → throw trước khi ghi DB', () => {
    const bad = { gender: 'OTHER', hairStyle: 0, hairColor: 0, outfitColor: 0 } as unknown as typeof appearance;
    expect(() =>
      buildStarterCharacter(
        { accountId: ACCOUNT_ID, name: 'Abc', nameNormalized: 'abc', race: 'HUMAN', appearance: bad },
        SPAWN,
      ),
    ).toThrow();
  });
});

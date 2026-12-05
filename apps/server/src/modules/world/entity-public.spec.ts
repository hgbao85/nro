import { createPlayerState, EntityFlags, EntitySpawnPublicSchema } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { toEntitySpawn, toEntityTuple, toSelfTuple } from './entity-public';
import { MapInstance } from './map-instance';
import { createPlayerEntity, type PlayerEntity } from './player-entity';

const inst = new MapInstance(new MapService(readMapSources()).get('dawn_village'), 1);
const proc = new InputProcessor(inputProcessorOptions(30));

function entity(): PlayerEntity {
  return createPlayerEntity({
    eid: 17,
    accountId: '3d1f6a8e-0000-4000-8000-000000000001',
    characterId: '3d1f6a8e-0000-4000-8000-000000000002',
    profile: {
      name: 'Mây_Bạc',
      race: 'SPIRIT',
      appearance: { gender: 'FEMALE', hairStyle: 2, hairColor: 1, outfitColor: 2 },
    },
    level: 3,
    exp: 300n,
    hp: 180,
    ki: 220,
    power: 12n,
    potential: 34n,
    gold: 56n,
    points: { hp: 1, ki: 2, atk: 3, def: 4 },
    playTimeBaseSec: 99,
    nowMs: 0,
    instance: inst,
    phys: { ...createPlayerState(1610.49, 575.5, 'left'), vx: -123.456, vy: 7.891, grounded: true },
    input: proc.createState(0),
    saveOffsetTick: 3,
  });
}

describe('entity-public (D-32)', () => {
  it('toEntitySpawn: đúng các khoá công khai, toạ độ Math.round, qua EntitySpawnPublicSchema', () => {
    const e = entity();
    e.anim = 2;
    e.flags = EntityFlags.FACING_LEFT | EntityFlags.GROUNDED;
    const spawn = toEntitySpawn(e);
    expect(Object.keys(spawn).sort()).toEqual(
      ['anim', 'appearance', 'eid', 'flags', 'kind', 'level', 'name', 'race', 'x', 'y'].sort(),
    );
    expect(spawn).toEqual({
      eid: 17,
      kind: 'player',
      name: 'Mây_Bạc',
      race: 'SPIRIT',
      level: 3,
      appearance: { gender: 'FEMALE', hairStyle: 2, hairColor: 1, outfitColor: 2 },
      x: 1610,
      y: 576,
      anim: 2,
      flags: 3,
    });
    expect(EntitySpawnPublicSchema.safeParse(spawn).success).toBe(true);
    const json = JSON.stringify(spawn);
    expect(json).not.toContain(e.accountId);
    expect(json).not.toContain(e.characterId);
  });

  it('appearance được chép đúng 4 khoá, không mang thuộc tính lạ', () => {
    const e = entity();
    const leaky = { ...e.profile.appearance, v: 1 };
    const withExtra: PlayerEntity = { ...e, profile: { ...e.profile, appearance: leaky } };
    const spawn = toEntitySpawn(withExtra);
    expect(Object.keys(spawn.appearance).sort()).toEqual(['gender', 'hairColor', 'hairStyle', 'outfitColor']);
    expect(EntitySpawnPublicSchema.safeParse(spawn).success).toBe(true);
  });

  it('toSelfTuple: round2, cờ chỉ FACING_LEFT/GROUNDED', () => {
    const e = entity();
    e.flags = EntityFlags.FACING_LEFT | EntityFlags.GROUNDED | EntityFlags.LINKDEAD;
    expect(toSelfTuple(e)).toEqual([1610.49, 575.5, -123.46, 7.89, 3]);
  });

  it('toEntityTuple: số nguyên, mang cờ của entity', () => {
    const e = entity();
    e.anim = 4;
    e.flags = 7;
    expect(toEntityTuple(e)).toEqual([17, 1610, 576, 4, 7]);
  });
});

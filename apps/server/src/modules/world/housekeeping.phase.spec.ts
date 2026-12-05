import { createPlayerState } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket } from './game-socket.types';
import { HousekeepingPhase } from './housekeeping.phase';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { PlayerDirectory } from './player-directory';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import type { PlayerLink } from './player-link';
import type { TickContext } from './tick-context';
import { HOUSEKEEPING_EVERY_TICKS, INSTANCE_EMPTY_REAP_MS } from './world.constants';

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));
const IDLE_MS = 1_000;

function setup(): { phase: HousekeepingPhase; directory: PlayerDirectory; instances: MapInstanceManager } {
  const config = loadConfig({ NODE_ENV: 'test', IDLE_TIMEOUT_MS: String(IDLE_MS), MAP_INSTANCE_CAPACITY: '1' });
  const instances = new MapInstanceManager(maps, config);
  instances.onModuleInit();
  const directory = new PlayerDirectory();
  return { phase: new HousekeepingPhase(directory, instances, config), directory, instances };
}

let nextEid = 0;
function entity(inst: MapInstance, link: PlayerLink | null, lastActiveAt: number): PlayerEntity {
  nextEid += 1;
  const e = createPlayerEntity({
    eid: nextEid,
    accountId: `a${nextEid}`,
    characterId: `c${nextEid}`,
    profile: {
      name: `P${nextEid}`,
      race: 'BLOOD',
      appearance: { gender: 'MALE', hairStyle: 2, hairColor: 2, outfitColor: 2 },
    },
    level: 1,
    exp: 0n,
    hp: 1,
    ki: 1,
    power: 0n,
    potential: 0n,
    gold: 0n,
    points: { hp: 0, ki: 0, atk: 0, def: 0 },
    playTimeBaseSec: 0,
    nowMs: lastActiveAt,
    instance: inst,
    phys: createPlayerState(400, 512),
    input: processor.createState(0),
    saveOffsetTick: 0,
  });
  e.link = link;
  return e;
}

function fakeLink(): PlayerLink & { kick: ReturnType<typeof vi.fn> } {
  return { socket: {} as GameSocket, reportViolation: vi.fn(), kick: vi.fn() };
}

function ctx(tick: number, nowMs: number): TickContext & { deferred: Array<() => void> } {
  const deferred: Array<() => void> = [];
  return { tick, nowMs, snapshotDue: true, transfers: [], defer: (fn) => deferred.push(fn), deferred };
}

describe('HousekeepingPhase (ARCHITECTURE.md mục 8.2 bước 6)', () => {
  it('chỉ chạy mỗi HOUSEKEEPING_EVERY_TICKS tick', () => {
    const { phase, directory, instances } = setup();
    const inst = instances.get('dawn_village:1');
    if (inst === undefined) throw new Error('thiếu khu');
    const link = fakeLink();
    directory.add(entity(inst, link, 0));
    const c = ctx(HOUSEKEEPING_EVERY_TICKS + 1, 10 * IDLE_MS);
    phase.run(c);
    expect(c.deferred).toHaveLength(0);
  });

  it('IDLE_TIMEOUT: kick được hoãn tới sau tick (không gọi trong run), chỉ người có socket và quá hạn', () => {
    const { phase, directory, instances } = setup();
    const inst = instances.get('dawn_village:1');
    if (inst === undefined) throw new Error('thiếu khu');
    const idle = fakeLink();
    const fresh = fakeLink();
    directory.add(entity(inst, idle, 0));
    directory.add(entity(inst, fresh, 5_000));
    directory.add(entity(inst, null, 0));
    const c = ctx(HOUSEKEEPING_EVERY_TICKS, 5_500);
    phase.run(c);
    expect(idle.kick).not.toHaveBeenCalled();
    expect(c.deferred).toHaveLength(1);
    for (const fn of c.deferred) fn();
    expect(idle.kick).toHaveBeenCalledWith('IDLE_TIMEOUT');
    expect(fresh.kick).not.toHaveBeenCalled();
  });

  it('huỷ khu ≥ 2 trống quá 60 s', () => {
    const { phase, instances } = setup();
    const one = instances.reserve('windy_meadow');
    if (one === null) throw new Error('thiếu khu');
    const e = entity(one, null, 0);
    one.add(e);
    const two = instances.reserve('windy_meadow');
    expect(two?.instanceNo).toBe(2);
    phase.run(ctx(HOUSEKEEPING_EVERY_TICKS, 0));
    phase.run(ctx(2 * HOUSEKEEPING_EVERY_TICKS, INSTANCE_EMPTY_REAP_MS));
    expect(instances.get('windy_meadow:2')).toBeUndefined();
    expect(instances.get('windy_meadow:1')).toBe(one);
  });
});

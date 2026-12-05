import { createPlayerState, EntityFlags, MAP_READY_TIMEOUT_MS } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket } from './game-socket.types';
import { LifecyclePhase } from './lifecycle.phase';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import type { PlayerLink } from './player-link';
import type { TickContext } from './tick-context';

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));

function setup(): { phase: LifecyclePhase; inst: MapInstance } {
  const instances = new MapInstanceManager(maps, loadConfig({ NODE_ENV: 'test' }));
  instances.onModuleInit();
  const inst = instances.get('dawn_village:1');
  if (inst === undefined) throw new Error('thiếu khu');
  return { phase: new LifecyclePhase(instances), inst };
}

function fakeLink(): PlayerLink & { join: ReturnType<typeof vi.fn> } {
  const join = vi.fn();
  return { socket: { join, leave: vi.fn() } as unknown as GameSocket, reportViolation: vi.fn(), kick: vi.fn(), join };
}

let nextEid = 0;
function entity(inst: MapInstance, link: PlayerLink | null, mapEnterSentAt = 0): PlayerEntity {
  nextEid += 1;
  const e = createPlayerEntity({
    eid: nextEid,
    accountId: `a${nextEid}`,
    characterId: `c${nextEid}`,
    profile: {
      name: `P${nextEid}`,
      race: 'SPIRIT',
      appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 1, outfitColor: 1 },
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
    nowMs: mapEnterSentAt,
    instance: inst,
    phys: createPlayerState(400, 512),
    input: processor.createState(0),
    saveOffsetTick: 0,
  });
  e.link = link;
  inst.add(e);
  return e;
}

const ctx = (nowMs: number): TickContext => ({ tick: 1, nowMs, snapshotDue: true, transfers: [], defer: (fn) => fn() });

describe('LifecyclePhase (ARCHITECTURE.md mục 8.2 bước 1, D-36)', () => {
  it('LOADING có socket: quá MAP_READY_TIMEOUT_MS thì tự kích hoạt, readyReceived vẫn false', () => {
    const { phase, inst } = setup();
    const link = fakeLink();
    const e = entity(inst, link, 1_000);
    phase.run(ctx(1_000 + MAP_READY_TIMEOUT_MS - 1));
    expect(e.lifecycle).toBe('LOADING');
    expect(inst.grid.has(e.eid)).toBe(false);
    phase.run(ctx(1_000 + MAP_READY_TIMEOUT_MS));
    expect(e.lifecycle).toBe('ACTIVE');
    expect(e.readyReceived).toBe(false);
    expect(e.activationPending).toBe(true);
    expect(link.join).toHaveBeenCalledWith(inst.room);
    expect(inst.grid.has(e.eid)).toBe(true);
  });

  it('LINKDEAD vừa gắn socket mới (resume): tự kích hoạt, tắt cờ LINKDEAD', () => {
    const { phase, inst } = setup();
    const e = entity(inst, fakeLink());
    e.lifecycle = 'LINKDEAD';
    e.flags |= EntityFlags.LINKDEAD;
    e.view.aoi.add(999);
    phase.run(ctx(MAP_READY_TIMEOUT_MS));
    expect(e.lifecycle).toBe('ACTIVE');
    expect(e.flags & EntityFlags.LINKDEAD).toBe(0);
    expect(e.view.aoi.size).toBe(0);
  });

  it('không socket, đã ACTIVE, hoặc đã nhận map:ready → không đụng', () => {
    const { phase, inst } = setup();
    const socketless = entity(inst, null);
    const active = entity(inst, fakeLink());
    active.lifecycle = 'ACTIVE';
    active.readyReceived = true;
    const linkdeadReady = entity(inst, fakeLink());
    linkdeadReady.lifecycle = 'LINKDEAD';
    linkdeadReady.readyReceived = true;
    phase.run(ctx(10 * MAP_READY_TIMEOUT_MS));
    expect(socketless.lifecycle).toBe('LOADING');
    expect(active.activationPending).toBe(false);
    expect(linkdeadReady.lifecycle).toBe('LINKDEAD');
  });
});

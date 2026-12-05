import { Buttons, createPlayerState, type MapId } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { type LoadedPortal, MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket } from './game-socket.types';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import type { PersistenceService } from './persistence.service';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import type { TickContext } from './tick-context';
import { TransferPhase } from './transfer.phase';

const proc = new InputProcessor(inputProcessorOptions(30));
const maps = new MapService(readMapSources());
let nextEid = 1;

interface Recorded {
  event: string;
  payload: unknown;
}

function setup(env: Record<string, string> = {}) {
  const manager = new MapInstanceManager(maps, loadConfig({ NODE_ENV: 'test', ...env }));
  manager.onModuleInit();
  const enqueue = vi.fn();
  const persistence = { enqueue } as unknown as PersistenceService;
  const phase = new TransferPhase(maps, manager, proc, persistence);
  return { manager, phase, enqueue };
}

function place(inst: MapInstance, x: number, y: number): { e: PlayerEntity; log: Recorded[]; left: string[] } {
  const eid = nextEid++;
  const log: Recorded[] = [];
  const left: string[] = [];
  const socket = {
    emit: (event: string, payload: unknown) => log.push({ event, payload }),
    join: vi.fn(),
    leave: (room: string) => left.push(room),
    conn: {},
  } as unknown as GameSocket;
  const e = createPlayerEntity({
    eid,
    accountId: `acc-${eid}`,
    characterId: `chr-${eid}`,
    profile: {
      name: `Nguoi${eid}`,
      race: 'HUMAN',
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
    },
    level: 1,
    exp: 0n,
    hp: 100,
    ki: 100,
    power: 0n,
    potential: 0n,
    gold: 0n,
    points: { hp: 0, ki: 0, atk: 0, def: 0 },
    playTimeBaseSec: 0,
    nowMs: 0,
    instance: inst,
    phys: createPlayerState(x, y, 'right', inst.map.grid),
    input: proc.createState(0),
    saveOffsetTick: 0,
  });
  e.link = { socket, reportViolation: vi.fn(), kick: vi.fn() };
  e.lifecycle = 'ACTIVE';
  e.readyReceived = true;
  inst.add(e);
  inst.grid.upsert(e.eid, e.phys.x, e.phys.y);
  return { e, log, left };
}

function reserve(manager: MapInstanceManager, mapId: MapId): MapInstance {
  const inst = manager.reserve(mapId);
  if (inst === null) throw new Error(`không xếp được khu ${mapId}`);
  return inst;
}

function ctxWith(nowMs: number, transfers: TickContext['transfers']): TickContext {
  return { tick: 77, nowMs, snapshotDue: true, transfers, defer: vi.fn() };
}

function toMeadow(inst: MapInstance): LoadedPortal {
  const p = inst.map.portals[0];
  if (p === undefined) throw new Error('thiếu portal');
  return p;
}

describe('TransferPhase — portal (D-38)', () => {
  it('đưa entity sang khu đích ở LOADING, gửi map:enter ngay, xếp hàng lưu DB', () => {
    const { manager, phase, enqueue } = setup();
    const dawn = reserve(manager, 'dawn_village');
    const { e, log, left } = place(dawn, 3771, 512);
    proc.accept(e.input, 9, Buttons.RIGHT);
    e.view.aoi.add(999);
    e.metaDirty = true;
    phase.run(ctxWith(5_000, [{ e, kind: 'portal', portal: toMeadow(dawn), xStart: 3760 }]));

    const meadow = manager.get('windy_meadow:1');
    expect(e.instance).toBe(meadow);
    expect(dawn.get(e.eid)).toBeUndefined();
    expect(meadow?.get(e.eid)).toBe(e);
    expect(dawn.grid.has(e.eid)).toBe(false);
    expect(meadow?.grid.has(e.eid)).toBe(false);
    expect(left).toEqual([dawn.room]);
    expect(e).toMatchObject({
      lifecycle: 'LOADING',
      readyReceived: false,
      activationPending: false,
      mapEnterSentAt: 5_000,
      portalCooldownUntil: 6_000,
      metaDirty: false,
    });
    expect(e.phys).toMatchObject({ x: 208, y: 640, vx: 0, vy: 0, facingLeft: false });
    expect(e.view.aoi.size).toBe(0);
    expect(e.input.queue).toEqual([]);
    expect(e.input.budget).toBe(5);
    expect(e.input.lastAcceptedSeq).toBe(9);
    expect(log).toEqual([
      {
        event: 'map:enter',
        payload: {
          mapId: 'windy_meadow',
          instanceId: 'windy_meadow:1',
          mapVersion: 1,
          spawn: { x: 208, y: 640, facing: 'right' },
          reason: 'portal',
        },
      },
    ]);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0]?.[0]).toMatchObject({
      characterId: e.characterId,
      mapId: 'windy_meadow',
      posX: 208,
      posY: 640,
    });
    expect(e.dirty).toBe(false);
  });

  it('map đích đầy (sức chứa 1, tối đa 1 khu) → huỷ, đẩy lùi + cảnh báo, không map:enter', () => {
    const { manager, phase, enqueue } = setup({ MAP_INSTANCE_CAPACITY: '1', MAX_INSTANCES_PER_MAP: '1' });
    const dawn = reserve(manager, 'dawn_village');
    place(reserve(manager, 'windy_meadow'), 336, 640);
    const { e, log } = place(dawn, 3771, 512);
    e.phys = { ...e.phys, vx: 220 };
    phase.run(ctxWith(5_000, [{ e, kind: 'portal', portal: toMeadow(dawn), xStart: 3760 }]));
    expect(e.instance).toBe(dawn);
    expect(e.lifecycle).toBe('ACTIVE');
    expect(e.phys.x).toBe(3766);
    expect(e.phys.vx).toBe(0);
    expect(dawn.grid.has(e.eid)).toBe(true);
    expect(e.pendingNotices).toEqual([
      { kind: 'warning', text: 'Đồng Cỏ Gió đang đầy, hãy thử lại sau', ttlMs: 4_000 },
    ]);
    expect(log).toEqual([]);
    expect(enqueue).not.toHaveBeenCalled();
    expect(manager.get('windy_meadow:1')?.occupancy).toBe(1);
  });
});

describe('TransferPhase — respawn (D-38, A-214)', () => {
  it('giữ nguyên khu (windy_meadow:2), về spawn default, map:enter respawn, không lưu ngay', () => {
    const { manager, phase, enqueue } = setup({ MAP_INSTANCE_CAPACITY: '1', MAX_INSTANCES_PER_MAP: '2' });
    place(reserve(manager, 'windy_meadow'), 336, 640);
    const second = reserve(manager, 'windy_meadow');
    expect(second.instanceId).toBe('windy_meadow:2');
    const { e, log, left } = place(second, 3700, 820);
    phase.run(ctxWith(8_000, [{ e, kind: 'respawn' }]));
    expect(e.instance).toBe(second);
    expect(second.get(e.eid)).toBe(e);
    expect(second.grid.has(e.eid)).toBe(false);
    expect(left).toEqual([second.room]);
    expect(e.lifecycle).toBe('LOADING');
    expect(e.phys).toMatchObject({ x: 336, y: 640 });
    expect(e.dirty).toBe(true);
    expect(log).toEqual([
      {
        event: 'map:enter',
        payload: {
          mapId: 'windy_meadow',
          instanceId: 'windy_meadow:2',
          mapVersion: 1,
          spawn: { x: 336, y: 640, facing: 'right' },
          reason: 'respawn',
        },
      },
    ]);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('entity không còn ACTIVE thì bỏ qua (phòng thủ)', () => {
    const { manager, phase } = setup();
    const { e, log } = place(reserve(manager, 'windy_meadow'), 3700, 820);
    e.lifecycle = 'LINKDEAD';
    phase.run(ctxWith(8_000, [{ e, kind: 'respawn' }]));
    expect(e.lifecycle).toBe('LINKDEAD');
    expect(log).toEqual([]);
  });
});

import { createPlayerState, EntityFlags, MAP_READY_TIMEOUT_MS } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { AccountLocks } from './account-locks';
import type { GameSocket } from './game-socket.types';
import { isGraceExpired, LifecyclePhase } from './lifecycle.phase';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import type { PlayerLink } from './player-link';
import type { TickContext } from './tick-context';

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));

function setup(): { phase: LifecyclePhase; inst: MapInstance; locks: AccountLocks } {
  const instances = new MapInstanceManager(maps, loadConfig({ NODE_ENV: 'test' }));
  instances.onModuleInit();
  const inst = instances.get('dawn_village:1');
  if (inst === undefined) throw new Error('thiếu khu');
  const locks = new AccountLocks();
  return { phase: new LifecyclePhase(instances, locks), inst, locks };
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

/** Tick có hàng hoãn riêng: trả về các việc hoãn để test chạy "sau tick". */
function deferringCtx(nowMs: number): { ctx: TickContext; deferred: Array<() => void> } {
  const deferred: Array<() => void> = [];
  return { ctx: { tick: 1, nowMs, snapshotDue: false, transfers: [], defer: (fn) => deferred.push(fn) }, deferred };
}

/** Entity không socket với hạn grace `until` (LINKDEAD mặc định, hoặc LOADING mất socket, A-286). */
function detached(inst: MapInstance, until: number, lifecycle: 'LINKDEAD' | 'LOADING' = 'LINKDEAD'): PlayerEntity {
  const e = entity(inst, null);
  e.lifecycle = lifecycle;
  if (lifecycle === 'LINKDEAD') e.flags |= EntityFlags.LINKDEAD;
  e.linkdeadUntil = until;
  return e;
}

describe('LifecyclePhase (ARCHITECTURE.md mục 8.2 bước 1, D-36)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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

  it('isGraceExpired: chỉ entity không socket có hạn; now = linkdeadUntil là đã hết', () => {
    const { inst } = setup();
    const e = detached(inst, 10_000);
    expect(isGraceExpired(e, 9_999)).toBe(false);
    expect(isGraceExpired(e, 10_000)).toBe(true);
    e.linkdeadUntil = null;
    expect(isGraceExpired(e, 99_999)).toBe(false);
    const linked = entity(inst, fakeLink());
    linked.linkdeadUntil = 0;
    expect(isGraceExpired(linked, 99_999)).toBe(false);
  });

  it('hết grace (LINKDEAD và LOADING không socket): listener được gọi sau tick (hoãn), không phải trong lúc run', () => {
    const { phase, inst } = setup();
    const dead = detached(inst, 10_000);
    const loading = detached(inst, 10_000, 'LOADING');
    const notYet = detached(inst, 10_001);
    const seen: PlayerEntity[] = [];
    phase.onGraceExpired((e) => seen.push(e));
    const { ctx: c, deferred } = deferringCtx(10_000);
    phase.run(c);
    expect(seen).toEqual([]);
    expect(deferred).toHaveLength(2);
    for (const fn of deferred) fn();
    expect(seen).toEqual([dead, loading]);
    expect(seen).not.toContain(notYet);
  });

  it('tài khoản đang giữ khoá handshake → bỏ qua ở tick này; có socket → không gọi', async () => {
    const { phase, inst, locks } = setup();
    const dead = detached(inst, 0);
    const linked = entity(inst, fakeLink());
    linked.lifecycle = 'LINKDEAD';
    linked.readyReceived = true;
    linked.linkdeadUntil = 0;
    const seen: PlayerEntity[] = [];
    phase.onGraceExpired((e) => seen.push(e));
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const held = locks.runExclusive(dead.accountId, () => gate);
    phase.run(ctx(5_000));
    expect(seen).toEqual([]);
    release();
    await held;
    phase.run(ctx(5_000));
    expect(seen).toEqual([dead]);
  });

  it('listener throw → world.grace_listener_failed tối đa 1 dòng/giây kèm count; listener sau vẫn chạy', () => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { phase, inst } = setup();
    const e = detached(inst, 0);
    const later = vi.fn();
    phase.onGraceExpired(() => {
      throw new Error('hỏng');
    });
    phase.onGraceExpired(later);
    for (let t = 0; t < 1_000; t += 50) phase.run(ctx(t));
    expect(later).toHaveBeenCalledTimes(20);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenLastCalledWith(
      expect.objectContaining({ msg: 'world.grace_listener_failed', characterId: e.characterId, count: 1 }),
    );
    phase.run(ctx(1_000));
    expect(error).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenLastCalledWith(expect.objectContaining({ msg: 'world.grace_listener_failed', count: 20 }));
  });
});

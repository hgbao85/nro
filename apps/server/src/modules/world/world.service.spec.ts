import { Buttons, EntityFlags, INPUT_BUDGET_START, type MapReadyPayload } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fnv1a32 } from '../../common/utils/fnv1a32';
import { loadConfig } from '../../infra/config/load-config';
import { type CharacterPlayRow, toWireFacing } from '../character';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { AccountLocks } from './account-locks';
import { EidAllocator } from './eid-allocator';
import type { GameLoopService } from './game-loop.service';
import type { GameSocket } from './game-socket.types';
import { LifecyclePhase } from './lifecycle.phase';
import { MapInstanceManager } from './map-instance-manager';
import type { PersistenceService } from './persistence.service';
import { PlayerDirectory } from './player-directory';
import type { PlayerEntity } from './player-entity';
import type { PlayerLink } from './player-link';
import type { TickContext } from './tick-context';
import { type LeaveCause, WorldService } from './world.service';

const maps = new MapService(readMapSources());
const APPEARANCE = { gender: 'MALE', hairStyle: 1, hairColor: 2, outfitColor: 0 } as const;

type FakeLink = PlayerLink & {
  join: ReturnType<typeof vi.fn>;
  leave: ReturnType<typeof vi.fn>;
  kick: ReturnType<typeof vi.fn>;
};

function fakeLink(): FakeLink {
  const join = vi.fn();
  const leave = vi.fn();
  return { socket: { join, leave } as unknown as GameSocket, reportViolation: vi.fn(), kick: vi.fn(), join, leave };
}

let seq = 0;
function row(over: Partial<CharacterPlayRow> = {}): CharacterPlayRow {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    accountId: 'acc-1',
    name: 'Tester',
    race: 'HUMAN',
    appearance: { v: 1, ...APPEARANCE },
    level: 1,
    exp: 0n,
    power: 7n,
    potential: 3n,
    gold: 0n,
    hp: 100,
    ki: 50,
    hpPoints: 1,
    kiPoints: 2,
    atkPoints: 3,
    defPoints: 4,
    mapId: 'dawn_village',
    posX: 1000.256,
    posY: 512,
    facing: 'LEFT',
    playTimeSec: 10,
    ...over,
  };
}

function setup() {
  const config = loadConfig({ NODE_ENV: 'test' });
  const clock = { t: 5_000, now: () => clock.t };
  const instances = new MapInstanceManager(maps, config);
  instances.onModuleInit();
  const directory = new PlayerDirectory();
  const loop = { inTick: false, defer: vi.fn((fn: () => void) => fn()) };
  const persistence = { enqueue: vi.fn(), onGone: vi.fn() };
  const locks = new AccountLocks();
  const lifecycle = new LifecyclePhase(instances, locks);
  const world = new WorldService(
    directory,
    instances,
    new EidAllocator(),
    loop as unknown as GameLoopService,
    persistence as unknown as PersistenceService,
    new InputProcessor(inputProcessorOptions(config.INPUT_MAX_PER_SEC)),
    lifecycle,
    clock,
    config,
  );
  /** Một bước 1 của tick tại `clock.t`; các việc hoãn chạy sau khi `run` trả về (như GameLoopService). */
  const tickLifecycle = (): void => {
    const deferred: Array<() => void> = [];
    const ctx: TickContext = {
      tick: 1,
      nowMs: clock.t,
      snapshotDue: false,
      transfers: [],
      defer: (fn) => deferred.push(fn),
    };
    loop.inTick = true;
    lifecycle.run(ctx);
    loop.inTick = false;
    for (const fn of deferred) fn();
  };
  const enter = (r: CharacterPlayRow = row()): PlayerEntity => {
    const position = maps.resolveLoadPosition({ mapId: r.mapId, x: r.posX, y: r.posY, facing: toWireFacing(r.facing) });
    const instance = instances.reserve(position.map.mapId);
    if (instance === null) throw new Error('đầy');
    return world.enterFresh({ row: r, position, instance, appearance: { ...APPEARANCE } });
  };
  return { world, clock, instances, directory, loop, persistence, enter, locks, tickLifecycle };
}

/** Entity đã vào game (ACTIVE, có socket, trong room và lưới AOI). */
function activeEntity(world: WorldService, e: PlayerEntity): FakeLink {
  const link = fakeLink();
  world.attachLink(e, link, 'login', []);
  world.handleMapReady(e, link, { mapId: e.instance.mapId, instanceId: e.instance.instanceId });
  return link;
}

describe('WorldService (S10.6, S13)', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  let error: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enterFresh: eid mới tăng dần, LOADING, chưa có socket, nằm trong khu và danh bạ', () => {
    const { world, enter, instances } = setup();
    const a = enter();
    const b = enter(row({ accountId: 'acc-2' }));
    expect([a.eid, b.eid]).toEqual([1, 2]);
    expect(a.lifecycle).toBe('LOADING');
    expect(a.link).toBeNull();
    expect(a.instance.instanceId).toBe('dawn_village:1');
    expect(instances.get('dawn_village:1')?.occupancy).toBe(2);
    expect(world.findByCharacter(a.characterId)).toBe(a);
    expect(world.findByAccount('acc-1')).toEqual([a]);
    expect(a.phys).toMatchObject({ x: 1000.26, y: 512, grounded: true, facingLeft: true });
    expect(a.input.budget).toBe(INPUT_BUDGET_START);
    expect(a.saveOffsetTick).toBe(fnv1a32(a.characterId) % 200);
    expect(a.points).toEqual({ hp: 1, ki: 2, atk: 3, def: 4 });
    expect(a.dirty).toBe(false);
    expect(a.chatSends.stamps).toEqual([]);
    expect(b.chatSends).not.toBe(a.chatSends);
  });

  it('enterFresh: cấp luôn tính lại từ EXP; lệch thì đánh dấu cần lưu và log character.level_fixed (A-208)', () => {
    const { enter } = setup();
    const e = enter(row({ level: 1, exp: 300n }));
    expect(e.level).toBe(3);
    expect(e.dirty).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'character.level_fixed', characterId: e.characterId, stored: 1, computed: 3 }),
    );
  });

  it('enterFresh: vị trí bị đặt lại thì entity cần lưu', () => {
    const { enter } = setup();
    expect(enter(row({ mapId: 'khong_co' })).dirty).toBe(true);
  });

  it('attachLink(login): đặt lại trạng thái socket và trả payload map:enter', () => {
    const { world, enter, clock } = setup();
    const e = enter();
    const link = fakeLink();
    clock.t = 9_000;
    const notices = [{ kind: 'event' as const, text: 'Sự kiện: mở cửa' }];
    const p = world.attachLink(e, link, 'login', notices);
    expect(p).toEqual({
      mapId: 'dawn_village',
      instanceId: 'dawn_village:1',
      mapVersion: 1,
      spawn: { x: 1000.26, y: 512, facing: 'left' },
      reason: 'login',
    });
    expect(e.link).toBe(link);
    expect(e).toMatchObject({ readyReceived: false, activationPending: false, mapEnterSentAt: 9_000 });
    expect(e.portalCooldownUntil).toBe(10_000);
    expect(e.lastActiveAt).toBe(9_000);
    expect(e.noticesOnActivation).toBe(notices);
  });

  it('attachLink(resume): ACTIVE → LINKDEAD (vẫn hiện, cờ bật); LOADING giữ LOADING (A-198)', () => {
    const { world, enter } = setup();
    const active = enter();
    active.lifecycle = 'ACTIVE';
    expect(world.attachLink(active, fakeLink(), 'resume', []).reason).toBe('resume');
    expect(active.lifecycle).toBe('LINKDEAD');
    expect(active.flags & EntityFlags.LINKDEAD).toBe(EntityFlags.LINKDEAD);
    expect(active.linkdeadUntil).toBeNull();
    const loading = enter(row({ accountId: 'acc-3' }));
    world.attachLink(loading, fakeLink(), 'resume', []);
    expect(loading.lifecycle).toBe('LOADING');
  });

  it('detachLink: ACTIVE → LINKDEAD + cờ, rời room, xoá hàng đợi input, hẹn grace; vẫn trong khu và lưới AOI', () => {
    const { world, enter, instances } = setup();
    const e = enter();
    const link = activeEntity(world, e);
    e.input.queue.push([1, Buttons.RIGHT], [2, Buttons.RIGHT]);
    e.input.budget = 7;
    world.detachLink(e, link, 15_000);
    expect(e).toMatchObject({ lifecycle: 'LINKDEAD', link: null, linkdeadUntil: 15_000 });
    expect(e.flags & EntityFlags.LINKDEAD).toBe(EntityFlags.LINKDEAD);
    expect(link.leave).toHaveBeenCalledWith('map:dawn_village:1');
    expect(e.input.queue).toEqual([]);
    expect(e.input.budget).toBe(INPUT_BUDGET_START);
    expect(world.findByCharacter(e.characterId)).toBe(e);
    expect(instances.get('dawn_village:1')?.isVisible(e)).toBe(true);
  });

  it('detachLink: LOADING giữ LOADING (A-286); link khác → không làm gì; cấm trong tick', () => {
    const { world, enter, loop } = setup();
    const e = enter();
    const link = fakeLink();
    world.attachLink(e, link, 'login', []);
    world.detachLink(e, fakeLink(), 15_000);
    expect(e).toMatchObject({ link, linkdeadUntil: null, lifecycle: 'LOADING' });
    world.detachLink(e, link, 15_000);
    expect(e).toMatchObject({ link: null, linkdeadUntil: 15_000, lifecycle: 'LOADING' });
    expect(e.flags & EntityFlags.LINKDEAD).toBe(0);
    loop.inTick = true;
    expect(() => world.detachLink(e, link, 1)).toThrow();
  });

  it('attachLink xoá linkdeadUntil cho entity LINKDEAD và LOADING không socket (huỷ hẹn gỡ)', () => {
    const { world, enter } = setup();
    const dead = enter();
    world.detachLink(dead, activeEntity(world, dead), 15_000);
    world.attachLink(dead, fakeLink(), 'resume', []);
    expect(dead).toMatchObject({ lifecycle: 'LINKDEAD', linkdeadUntil: null });
    const loading = enter(row({ accountId: 'acc-4' }));
    const l = fakeLink();
    world.attachLink(loading, l, 'login', []);
    world.detachLink(loading, l, 15_000);
    world.attachLink(loading, fakeLink(), 'resume', []);
    expect(loading).toMatchObject({ lifecycle: 'LOADING', linkdeadUntil: null });
  });

  it("hết grace: leave('grace_expired') sau tick, chỉ khi vẫn không socket và còn trong danh bạ", async () => {
    const { world, enter, clock, persistence, locks, tickLifecycle } = setup();
    const causes: LeaveCause[] = [];
    world.onLeave((_e, cause) => causes.push(cause));
    const e = enter();
    world.detachLink(e, activeEntity(world, e), clock.t + 10_000);
    clock.t += 9_999;
    tickLifecycle();
    expect(world.findByCharacter(e.characterId)).toBe(e);
    clock.t += 1;
    let release = (): void => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const held = locks.runExclusive(e.accountId, () => gate);
    tickLifecycle();
    expect(world.findByCharacter(e.characterId)).toBe(e);
    release();
    await held;
    tickLifecycle();
    expect(world.findByCharacter(e.characterId)).toBeUndefined();
    expect(causes).toEqual(['grace_expired']);
    expect(persistence.enqueue).toHaveBeenCalledTimes(1);
    // Entity đã gắn lại socket hoặc đã bị gỡ: grace listener không làm gì.
    const back = enter(row({ accountId: 'acc-5' }));
    world.detachLink(back, activeEntity(world, back), clock.t);
    world.attachLink(back, fakeLink(), 'resume', []);
    tickLifecycle();
    expect(world.findByCharacter(back.characterId)).toBe(back);
    expect(causes).toEqual(['grace_expired']);
  });

  it('onLeave: listener nhận (e, cause) theo thứ tự đăng ký; listener throw → log, listener sau vẫn chạy', () => {
    const { world, enter } = setup();
    const seen: string[] = [];
    world.onLeave((x, cause) => seen.push(`a:${x.eid}:${cause}:${world.findByCharacter(x.characterId) === undefined}`));
    world.onLeave(() => {
      throw new Error('hỏng');
    });
    world.onLeave((x, cause) => seen.push(`c:${x.eid}:${cause}`));
    const e = enter();
    world.leave(e, 'revoked');
    world.leave(e, 'kicked');
    expect(seen).toEqual([`a:${e.eid}:revoked:true`, `c:${e.eid}:revoked`]);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'world.leave_listener_failed', cause: 'revoked', characterId: e.characterId }),
    );
  });

  it('handleMapReady: socket cũ → INTERNAL; sai map/khu → MAP_MISMATCH; khớp → kích hoạt; gửi trùng → chỉ readyReceived', () => {
    const { world, enter } = setup();
    const e = enter();
    const link = fakeLink();
    world.attachLink(e, link, 'login', []);
    const ok: MapReadyPayload = { mapId: 'dawn_village', instanceId: 'dawn_village:1' };
    expect(world.handleMapReady(e, fakeLink(), ok)).toEqual({ ok: false, code: 'INTERNAL' });
    expect(world.handleMapReady(e, link, { mapId: 'windy_meadow', instanceId: 'dawn_village:1' })).toEqual({
      ok: false,
      code: 'MAP_MISMATCH',
    });
    expect(world.handleMapReady(e, link, { mapId: 'dawn_village', instanceId: 'dawn_village:2' })).toEqual({
      ok: false,
      code: 'MAP_MISMATCH',
    });
    expect(e.lifecycle).toBe('LOADING');
    expect(world.handleMapReady(e, link, ok)).toEqual({ ok: true });
    expect(e).toMatchObject({ lifecycle: 'ACTIVE', readyReceived: true, activationPending: true });
    expect(link.join).toHaveBeenCalledWith('map:dawn_village:1');
    expect(e.instance.grid.has(e.eid)).toBe(true);
    e.activationPending = false;
    e.readyReceived = false; // như sau khi server tự kích hoạt
    expect(world.handleMapReady(e, link, ok)).toEqual({ ok: true });
    expect(e.readyReceived).toBe(true);
    expect(e.activationPending).toBe(false);
  });

  it('leave: lưu ngay (không gold), rời room, gỡ khỏi khu và danh bạ; gọi lại không sao; cấm trong tick', () => {
    const { world, enter, persistence, instances, loop } = setup();
    const e = enter();
    const link = fakeLink();
    world.attachLink(e, link, 'login', []);
    world.handleMapReady(e, link, { mapId: 'dawn_village', instanceId: 'dawn_village:1' });
    e.dirty = true;
    world.leave(e, 'client_disconnect');
    expect(persistence.enqueue).toHaveBeenCalledTimes(1);
    const saved = persistence.enqueue.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(saved).toMatchObject({
      characterId: e.characterId,
      mapId: 'dawn_village',
      posX: 1000.26,
      posY: 512,
      facing: 'LEFT',
    });
    expect(saved).not.toHaveProperty('gold');
    expect(saved).not.toHaveProperty('gems');
    expect(e.dirty).toBe(false);
    expect(link.leave).toHaveBeenCalledWith('map:dawn_village:1');
    expect(e.link).toBeNull();
    expect(instances.get('dawn_village:1')?.occupancy).toBe(0);
    expect(world.findByCharacter(e.characterId)).toBeUndefined();
    world.leave(e, 'kicked');
    expect(persistence.enqueue).toHaveBeenCalledTimes(1);
    const other = enter(row({ accountId: 'acc-9' }));
    loop.inTick = true;
    expect(() => world.leave(other, 'kicked')).toThrow();
  });

  it('setVitals: HP/KI/EXP, cấp từ EXP; đổi cấp → metaDirty; luôn statsDirty + dirty', () => {
    const { world, enter } = setup();
    const e = enter();
    world.setVitals(e, { hp: 5 });
    expect(e).toMatchObject({ hp: 5, statsDirty: true, metaDirty: false, dirty: true });
    world.setVitals(e, { exp: 300n, ki: 1 });
    expect(e).toMatchObject({ exp: 300n, level: 3, ki: 1, metaDirty: true });
  });

  it('snapshotFor: playTimeSec = base + giây đã chơi', () => {
    const { world, enter, clock } = setup();
    const e = enter();
    clock.t += 65_400;
    expect(world.snapshotFor(e)).toMatchObject({ playTimeSec: 75, hpPoints: 1, defPoints: 4, power: 7n });
  });

  it("onGone: còn socket → kick CHARACTER_DELETED (hoãn qua loop); không socket → leave('deleted')", () => {
    const { enter, persistence, loop, world } = setup();
    const onGone = persistence.onGone.mock.calls[0]?.[0] as (id: string) => void;
    const online = enter();
    const link = fakeLink();
    world.attachLink(online, link, 'login', []);
    onGone(online.characterId);
    expect(loop.defer).toHaveBeenCalled();
    expect(link.kick).toHaveBeenCalledWith('CHARACTER_DELETED');
    const socketless = enter(row({ accountId: 'acc-7' }));
    onGone(socketless.characterId);
    expect(world.findByCharacter(socketless.characterId)).toBeUndefined();
    onGone('khong-co');
  });

  it('canPlace/reserveInstance/forEachEntity', () => {
    const { world, enter } = setup();
    expect(world.canPlace('windy_meadow')).toBe(true);
    expect(world.reserveInstance('windy_meadow')?.instanceId).toBe('windy_meadow:1');
    enter();
    enter(row({ accountId: 'acc-2' }));
    const seen: number[] = [];
    world.forEachEntity((e) => seen.push(e.eid));
    expect(seen).toEqual([1, 2]);
  });
});

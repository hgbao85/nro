import { EntityFlags, INPUT_BUDGET_START, type MapReadyPayload } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fnv1a32 } from '../../common/utils/fnv1a32';
import { loadConfig } from '../../infra/config/load-config';
import { type CharacterPlayRow, toWireFacing } from '../character';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { EidAllocator } from './eid-allocator';
import type { GameLoopService } from './game-loop.service';
import type { GameSocket } from './game-socket.types';
import { MapInstanceManager } from './map-instance-manager';
import type { PersistenceService } from './persistence.service';
import { PlayerDirectory } from './player-directory';
import type { PlayerEntity } from './player-entity';
import type { PlayerLink } from './player-link';
import { WorldService } from './world.service';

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
  const world = new WorldService(
    directory,
    instances,
    new EidAllocator(),
    loop as unknown as GameLoopService,
    persistence as unknown as PersistenceService,
    new InputProcessor(inputProcessorOptions(config.INPUT_MAX_PER_SEC)),
    clock,
    config,
  );
  const enter = (r: CharacterPlayRow = row()): PlayerEntity => {
    const position = maps.resolveLoadPosition({ mapId: r.mapId, x: r.posX, y: r.posY, facing: toWireFacing(r.facing) });
    const instance = instances.reserve(position.map.mapId);
    if (instance === null) throw new Error('đầy');
    return world.enterFresh({ row: r, position, instance, appearance: { ...APPEARANCE } });
  };
  return { world, clock, instances, directory, loop, persistence, enter };
}

describe('WorldService (S10.6, S13)', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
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
  });

  it('enterFresh: cấp luôn tính lại từ EXP; lệch thì đánh dấu cần lưu và log character.level_fixed (A-208)', () => {
    const { enter } = setup();
    const e = enter(row({ level: 1, exp: 300n }));
    expect(e.level).toBe(3);
    expect(e.dirty).toBe(true);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'character.level_fixed', characterId: e.characterId, stored: 1, level: 3 }),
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

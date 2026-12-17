import { AnimId, Buttons, createPlayerState, EntityFlags, type MapSource } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { withPortalMinLevel } from '../../../test/support/map-fixtures';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameSocket } from './game-socket.types';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { createPlayerEntity, type PlayerEntity, type PlayerLifecycle } from './player-entity';
import type { PlayerLink } from './player-link';
import { SimulationPhase } from './simulation.phase';
import type { TickContext } from './tick-context';

const proc = new InputProcessor(inputProcessorOptions(30));
let nextEid = 1;

function world(sources: readonly MapSource[] = readMapSources()) {
  const maps = new MapService(sources);
  const manager = new MapInstanceManager(maps, loadConfig({ NODE_ENV: 'test' }));
  manager.onModuleInit();
  return { manager, phase: new SimulationPhase(manager, proc, maps), inst: (id: string) => mustGet(manager, id) };
}

function mustGet(manager: MapInstanceManager, id: string): MapInstance {
  const inst = manager.get(id);
  if (inst === undefined) throw new Error(`thiếu khu ${id}`);
  return inst;
}

function fakeLink(): PlayerLink & { reportViolation: ReturnType<typeof vi.fn> } {
  const socket = { emit: vi.fn(), join: vi.fn(), leave: vi.fn(), conn: {} } as unknown as GameSocket;
  return { socket, reportViolation: vi.fn(), kick: vi.fn() };
}

interface SpawnOpts {
  lifecycle?: PlayerLifecycle;
  ready?: boolean;
  level?: number;
}

function spawnAt(inst: MapInstance, x: number, y: number, o: SpawnOpts = {}): PlayerEntity {
  const eid = nextEid++;
  const e = createPlayerEntity({
    eid,
    accountId: `acc-${eid}`,
    characterId: `chr-${eid}`,
    profile: {
      name: `Nguoi${eid}`,
      race: 'HUMAN',
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
    },
    level: o.level ?? 1,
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
  e.link = fakeLink();
  e.lifecycle = o.lifecycle ?? 'ACTIVE';
  e.readyReceived = o.ready ?? true;
  inst.add(e);
  if (inst.isVisible(e)) inst.grid.upsert(e.eid, e.phys.x, e.phys.y);
  return e;
}

function tickCtx(nowMs: number, tick = 1): { ctx: TickContext; deferred: Array<() => void> } {
  const deferred: Array<() => void> = [];
  const ctx: TickContext = { tick, nowMs, snapshotDue: true, transfers: [], defer: (fn) => deferred.push(fn) };
  return { ctx, deferred };
}

describe('SimulationPhase — 2a di chuyển', () => {
  it('ACTIVE + map:ready: mỗi input một bước; anim, cờ, ô lưới, dirty cập nhật', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('dawn_village:1'), 400, 512);
    proc.accept(e.input, 1, Buttons.RIGHT);
    phase.run(tickCtx(10_000).ctx);
    expect(e.phys.x).toBe(411);
    expect(e.anim).toBe(AnimId.RUN);
    expect(e.flags).toBe(EntityFlags.GROUNDED);
    expect(e.dirty).toBe(true);
    expect(e.input.lastProcessedSeq).toBe(1);
    expect(inst('dawn_village:1').grid.query(411, 512, 411, 512, [])).toContain(e.eid);
  });

  it('ACTIVE chưa map:ready (tự kích hoạt): bước trung tính, không đọc hàng đợi, không tính ngân sách', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('dawn_village:1'), 400, 300, { ready: false });
    proc.accept(e.input, 1, Buttons.RIGHT);
    phase.run(tickCtx(10_000).ctx);
    expect(e.phys.x).toBe(400);
    expect(e.phys.y).toBeGreaterThan(300);
    expect(e.input.queue).toHaveLength(1);
    expect(e.input.budget).toBe(5);
  });

  it('LOADING không được mô phỏng', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('dawn_village:1'), 400, 300, { lifecycle: 'LOADING' });
    const before = e.phys;
    phase.run(tickCtx(10_000).ctx);
    expect(e.phys).toBe(before);
    expect(e.dirty).toBe(false);
  });

  it('INPUT_OVER_BUDGET được hoãn qua ctx.defer, không báo trong tick, mang mốc giờ của tick', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('dawn_village:1'), 400, 512);
    const link = e.link as ReturnType<typeof fakeLink>;
    const now = 20_000;
    e.input.budget = -2;
    e.input.overBudgetSince = now - 2_500;
    e.input.lastOverBudgetAt = now - 50;
    proc.accept(e.input, 1, Buttons.RIGHT);
    const { ctx, deferred } = tickCtx(now);
    phase.run(ctx);
    expect(link.reportViolation).not.toHaveBeenCalled();
    expect(deferred).toHaveLength(1);
    deferred.forEach((fn) => fn());
    expect(link.reportViolation).toHaveBeenCalledWith('INPUT_OVER_BUDGET', 'move:input', now);
  });
});

describe('SimulationPhase — 2b biên dưới map (D-38, D-39)', () => {
  it('ACTIVE rơi qua hố của windy_meadow → yêu cầu respawn, bỏ qua portal', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('windy_meadow:1'), 3700, 811, { ready: false });
    const { ctx } = tickCtx(10_000);
    phase.run(ctx);
    expect(ctx.transfers).toEqual([{ e, kind: 'respawn' }]);
  });

  it('LINKDEAD rơi khỏi đáy → đặt lại spawn default tại chỗ, vẫn LINKDEAD, không chuyển map', () => {
    const { phase, inst } = world();
    const meadow = inst('windy_meadow:1');
    const e = spawnAt(meadow, 3700, 811, { lifecycle: 'LINKDEAD' });
    const { ctx } = tickCtx(10_000);
    phase.run(ctx);
    expect(ctx.transfers).toEqual([]);
    expect(e.lifecycle).toBe('LINKDEAD');
    expect(e.phys).toMatchObject({ x: 336, y: 640, vx: 0, vy: 0, grounded: true });
    expect(e.flags & EntityFlags.LINKDEAD).toBe(EntityFlags.LINKDEAD);
    expect(e.dirty).toBe(true);
    expect((e.link?.socket.emit as ReturnType<typeof vi.fn>).mock.calls).toEqual([]);
  });
});

describe('SimulationPhase — 2c portal (D-38)', () => {
  it('chạm portal sau bước di chuyển → yêu cầu chuyển, kèm x đầu tick', () => {
    const { phase, inst } = world();
    const dawn = inst('dawn_village:1');
    const e = spawnAt(dawn, 3760, 512);
    proc.accept(e.input, 1, Buttons.RIGHT);
    const { ctx } = tickCtx(10_000);
    phase.run(ctx);
    expect(e.phys.x).toBe(3771);
    expect(ctx.transfers).toEqual([{ e, kind: 'portal', portal: dawn.map.portals[0], xStart: 3760 }]);
  });

  it('còn trong PORTAL_COOLDOWN_MS → bỏ qua, không đẩy lùi, không thông báo', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('dawn_village:1'), 3760, 512);
    e.portalCooldownUntil = 10_500;
    proc.accept(e.input, 1, Buttons.RIGHT);
    const { ctx } = tickCtx(10_000);
    phase.run(ctx);
    expect(ctx.transfers).toEqual([]);
    expect(e.phys.x).toBe(3771);
    expect(e.pendingNotices).toEqual([]);
  });

  it('LINKDEAD chồng portal → không chuyển, không đẩy lùi, không thông báo', () => {
    const { phase, inst } = world();
    const e = spawnAt(inst('dawn_village:1'), 3800, 512, { lifecycle: 'LINKDEAD' });
    const { ctx } = tickCtx(10_000);
    phase.run(ctx);
    expect(ctx.transfers).toEqual([]);
    expect(e.phys.x).toBe(3800);
    expect(e.pendingNotices).toEqual([]);
  });

  it('chưa đủ minLevel → đẩy lùi (vx 0) + cảnh báo tối đa 1 lần mỗi giây', () => {
    const { phase, inst } = world(withPortalMinLevel('to_windy_meadow', 10));
    const e = spawnAt(inst('dawn_village:1'), 3760, 512);
    for (const [seq, now] of [
      [1, 10_000],
      [2, 10_050],
      [3, 10_999],
      [4, 11_000],
    ] as const) {
      proc.accept(e.input, seq, Buttons.RIGHT);
      const { ctx } = tickCtx(now);
      phase.run(ctx);
      expect(ctx.transfers).toEqual([]);
      expect(e.phys.x).toBe(3766);
      expect(e.phys.vx).toBe(0);
    }
    expect(e.pendingNotices).toEqual([
      { kind: 'warning', text: 'Cần đạt cấp 10 để vào Đồng Cỏ Gió', ttlMs: 4_000 },
      { kind: 'warning', text: 'Cần đạt cấp 10 để vào Đồng Cỏ Gió', ttlMs: 4_000 },
    ]);
  });

  it('đủ cấp với minLevel 10 → được chuyển', () => {
    const { phase, inst } = world(withPortalMinLevel('to_windy_meadow', 10));
    const e = spawnAt(inst('dawn_village:1'), 3760, 512, { level: 10 });
    proc.accept(e.input, 1, Buttons.RIGHT);
    const { ctx } = tickCtx(10_000);
    phase.run(ctx);
    expect(ctx.transfers).toHaveLength(1);
  });
});

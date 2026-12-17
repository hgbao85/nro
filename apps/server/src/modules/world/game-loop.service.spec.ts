import { createPlayerState, INPUT_BUDGET_MAX, INPUT_BUDGET_START } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { AutosavePhase } from './autosave.phase';
import { GameLoopService } from './game-loop.service';
import type { HousekeepingPhase } from './housekeeping.phase';
import type { LifecyclePhase } from './lifecycle.phase';
import { MapInstance } from './map-instance';
import type { MetricsService } from './metrics.service';
import type { OutboundPhase } from './outbound.phase';
import { PlayerDirectory } from './player-directory';
import { createPlayerEntity, type PlayerEntity, type PlayerLifecycle } from './player-entity';
import type { SimulationPhase } from './simulation.phase';
import type { TickContext, TickPhase } from './tick-context';
import type { TransferPhase } from './transfer.phase';

const PHASES = ['lifecycle', 'simulation', 'transfer', 'outbound', 'autosave', 'housekeeping'] as const;
type PhaseKey = (typeof PHASES)[number];

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));
const inst = new MapInstance(maps.get('dawn_village'), 1);

function entity(eid: number, lifecycle: PlayerLifecycle, readyReceived: boolean): PlayerEntity {
  const e = createPlayerEntity({
    eid,
    accountId: `a${eid}`,
    characterId: `c${eid}`,
    profile: {
      name: `P${eid}`,
      race: 'HUMAN',
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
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
    nowMs: 0,
    instance: inst,
    phys: createPlayerState(400, 512),
    input: processor.createState(0),
    saveOffsetTick: 0,
  });
  e.lifecycle = lifecycle;
  e.readyReceived = readyReceived;
  return e;
}

interface Harness {
  loop: GameLoopService;
  clock: { t: number; now(): number };
  directory: PlayerDirectory;
  metrics: {
    recordTick: ReturnType<typeof vi.fn>;
    recordSkipped: ReturnType<typeof vi.fn>;
    sampleInputQueues: ReturnType<typeof vi.fn>;
  };
  order: string[];
}

function harness(overrides: Partial<Record<PhaseKey, (ctx: TickContext) => void>> = {}, snapshotEvery = '1'): Harness {
  const config = loadConfig({ NODE_ENV: 'test', SNAPSHOT_EVERY_N_TICKS: snapshotEvery });
  const clock = { t: 0, now: () => clock.t };
  const directory = new PlayerDirectory();
  const order: string[] = [];
  const metrics = {
    recordTick: vi.fn(),
    recordSkipped: vi.fn(),
    sampleInputQueues: vi.fn(),
  };
  const phase = (key: PhaseKey): TickPhase => ({
    run: (ctx) => {
      order.push(key);
      overrides[key]?.(ctx);
    },
  });
  const loop = new GameLoopService(
    clock,
    config,
    directory,
    processor,
    metrics as unknown as MetricsService,
    phase('lifecycle') as unknown as LifecyclePhase,
    phase('simulation') as unknown as SimulationPhase,
    phase('transfer') as unknown as TransferPhase,
    phase('outbound') as unknown as OutboundPhase,
    phase('autosave') as unknown as AutosavePhase,
    phase('housekeeping') as unknown as HousekeepingPhase,
  );
  return { loop, clock, directory, metrics, order };
}

describe('GameLoopService (ARCHITECTURE.md mục 8.2, S10.4)', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  let error: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('chạy phase theo đúng thứ tự 1→6 (autosave giữa outbound và housekeeping) rồi ghi metric', () => {
    const h = harness({ outbound: () => (h.clock.t += 3) });
    h.directory.add(entity(1, 'ACTIVE', true));
    h.loop.runTick(1, 0, 0);
    expect(h.order).toEqual([...PHASES]);
    expect(h.metrics.recordTick).toHaveBeenCalledWith(3, 1);
    expect(h.loop.tick).toBe(1);
  });

  it('metrics dev (P1-35): lấy mẫu hàng đợi input của danh bạ sau lifecycle, trước simulation', () => {
    const calls: string[] = [];
    const h = harness({ lifecycle: () => calls.push('lifecycle'), simulation: () => calls.push('simulation') });
    h.metrics.sampleInputQueues.mockImplementation((entities: Iterable<PlayerEntity>) => {
      calls.push(`input-depth:${[...entities].map((e) => e.eid).join(',')}`);
    });
    h.directory.add(entity(1, 'ACTIVE', true));
    h.directory.add(entity(2, 'LOADING', false));
    h.loop.runTick(1, 0, 0);
    expect(calls).toEqual(['lifecycle', 'input-depth:1,2', 'simulation']);
    expect(error).not.toHaveBeenCalled();
  });

  it('ctx: tick, nowMs, snapshotDue theo SNAPSHOT_EVERY_N_TICKS, transfers mới mỗi tick', () => {
    const seen: Array<Pick<TickContext, 'tick' | 'nowMs' | 'snapshotDue'> & { transfers: number }> = [];
    const h = harness(
      {
        simulation: (ctx) => {
          seen.push({
            tick: ctx.tick,
            nowMs: ctx.nowMs,
            snapshotDue: ctx.snapshotDue,
            transfers: ctx.transfers.length,
          });
          ctx.transfers.push({ e: entity(9, 'ACTIVE', true), kind: 'respawn' });
        },
      },
      '2',
    );
    h.loop.runTick(1, 50, 50);
    h.loop.runTick(2, 101, 100);
    expect(seen).toEqual([
      { tick: 1, nowMs: 50, snapshotDue: false, transfers: 0 },
      { tick: 2, nowMs: 101, snapshotDue: true, transfers: 0 },
    ]);
  });

  it('defer trong tick chạy sau khi tick xong (inTick = false); ngoài tick chạy ngay', () => {
    const events: string[] = [];
    const h = harness({
      simulation: (ctx) => ctx.defer(() => events.push(`kick inTick=${String(h.loop.inTick)} after=${h.order.length}`)),
    });
    h.loop.runTick(1, 0, 0);
    expect(events).toEqual([`kick inTick=false after=${PHASES.length}`]);
    h.loop.defer(() => events.push('ngay'));
    expect(events.at(-1)).toBe('ngay');
  });

  it('phase ném lỗi: log tick.error, phase sau vẫn chạy, defer vẫn chạy, tick sau chạy bình thường', () => {
    const deferred = vi.fn();
    const h = harness({
      simulation: (ctx) => {
        ctx.defer(deferred);
        throw new Error('hỏng');
      },
    });
    h.loop.runTick(1, 0, 0);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'tick.error', tick: 1, phase: 'simulation' }));
    expect(h.order).toEqual([...PHASES]);
    expect(deferred).toHaveBeenCalledTimes(1);
    expect(h.loop.inTick).toBe(false);
    h.loop.runTick(2, 50, 50);
    expect(h.order).toHaveLength(PHASES.length * 2);
  });

  it('autosave ném lỗi: log tick.error phase autosave, housekeeping vẫn chạy', () => {
    const h = harness({
      autosave: () => {
        throw new Error('autosave hỏng');
      },
    });
    h.loop.runTick(1, 0, 0);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'tick.error', tick: 1, phase: 'autosave' }));
    expect(h.order).toEqual([...PHASES]);
    expect(h.order.at(-1)).toBe('housekeeping');
  });

  it('lỗi trong callback hoãn chỉ được log, các callback khác vẫn chạy', () => {
    const second = vi.fn();
    const h = harness({
      housekeeping: (ctx) => {
        ctx.defer(() => {
          throw new Error('kick lỗi');
        });
        ctx.defer(second);
      },
    });
    h.loop.runTick(20, 0, 0);
    expect(second).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ msg: 'tick.error', phase: 'defer' }));
  });

  it('bỏ k tick: cộng k ngân sách (trần 25) chỉ cho ACTIVE đã gửi map:ready (AR-33)', () => {
    const h = harness();
    const ready = entity(1, 'ACTIVE', true);
    const auto = entity(2, 'ACTIVE', false);
    const loading = entity(3, 'LOADING', false);
    const linkdead = entity(4, 'LINKDEAD', true);
    for (const e of [ready, auto, loading, linkdead]) h.directory.add(e);
    h.loop.onSkip(3, 10);
    expect(ready.input.budget).toBe(INPUT_BUDGET_START + 3);
    for (const e of [auto, loading, linkdead]) expect(e.input.budget).toBe(INPUT_BUDGET_START);
    h.loop.onSkip(100, 120);
    expect(ready.input.budget).toBe(INPUT_BUDGET_MAX);
    expect(h.metrics.recordSkipped).toHaveBeenCalledWith(3);
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ msg: 'tick.skipped', skipped: 3, tick: 10 }));
    expect(h.loop.tick).toBe(120);
  });

  it('tickFloat tăng đơn điệu theo đồng hồ, luôn ≥ tick, kể cả khi chạy trễ và bỏ tick (A-195)', () => {
    const h = harness();
    const samples: number[] = [];
    const sample = (t: number): void => {
      h.clock.t = t;
      const f = h.loop.tickFloat();
      expect(f).toBeGreaterThanOrEqual(h.loop.tick);
      samples.push(f);
    };
    h.loop.runTick(1, 70, 50); // tick 1 chạy trễ 20 ms
    sample(75);
    sample(99);
    h.loop.runTick(2, 120, 100);
    sample(121);
    h.loop.runTick(3, 121, 150); // chạy dồn sớm hơn mốc
    sample(122);
    sample(160);
    h.loop.onSkip(4, 7); // treo: mốc nhảy 4 × 50 ms
    sample(360);
    h.loop.runTick(8, 400, 400);
    sample(410);
    for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1] ?? 0);
    expect(h.loop.tickFloat(410)).toBeCloseTo(8.2, 6);
    expect(h.loop.tickFloat(75)).toBe(8);
  });

  it('tick chậm (> 25 ms): warn tick.slow tối đa 1 dòng/giây kèm số lần; > 50 ms: tick.overrun', () => {
    const h = harness({ simulation: () => (h.clock.t += 30) });
    h.loop.runTick(1, 0, 0);
    h.loop.runTick(2, 50, 50);
    h.loop.runTick(3, 1_100, 100);
    const slow = warn.mock.calls.map((c) => c[0]).filter((x) => (x as { msg?: string }).msg === 'tick.slow');
    expect(slow).toHaveLength(2);
    expect(slow[1]).toMatchObject({ count: 2, tick: 3 });
    const h2 = harness({ simulation: () => (h2.clock.t += 60) });
    h2.loop.runTick(1, 0, 0);
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ msg: 'tick.overrun', tick: 1 }));
  });

  it('stop() gọi nhiều lần không sao, kể cả khi chưa start', () => {
    const h = harness();
    h.loop.stop();
    h.loop.start();
    h.loop.stop();
    h.loop.stop();
    expect(h.loop.inTick).toBe(false);
  });
});

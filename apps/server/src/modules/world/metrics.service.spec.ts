import { EventEmitter } from 'node:events';
import { createPlayerState, DevMetricsResponseSchema, engineFrameBytes } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { GameClock } from './clock';
import type { GameNamespace, GameSocket } from './game-socket.types';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { MetricsService } from './metrics.service';
import type { OutboundPhase } from './outbound.phase';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import { percentileOf, TickHistogram } from './tick-histogram';
import { WorldTransport } from './world-transport';

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));

function addEntity(inst: MapInstance, eid: number): void {
  inst.add(
    createPlayerEntity({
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
    }),
  );
}

interface Harness {
  metrics: MetricsService;
  clock: { t: number } & GameClock;
  instances: MapInstanceManager;
  transport: WorldTransport;
  outbound: { snapshotsSkipped: number };
}

function setup(env: Record<string, string> = {}): Harness {
  const config = loadConfig({ NODE_ENV: 'test', ...env });
  const clock = { t: 0, now: () => clock.t };
  const instances = new MapInstanceManager(maps, config);
  instances.onModuleInit();
  const transport = new WorldTransport();
  const outbound = { snapshotsSkipped: 0 };
  const metrics = new MetricsService(config, clock, transport, instances, outbound as unknown as OutboundPhase);
  return { metrics, clock, instances, transport, outbound };
}

describe('TickHistogram / percentileOf', () => {
  it('p50/p95/p99 kiểu nearest-rank', () => {
    const sorted = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentileOf(sorted, 50)).toBe(50);
    expect(percentileOf(sorted, 95)).toBe(95);
    expect(percentileOf(sorted, 99)).toBe(99);
    expect(percentileOf([], 99)).toBe(0);
  });

  it('chỉ giữ TICK_HISTOGRAM_SIZE giá trị gần nhất', () => {
    const h = new TickHistogram(200);
    for (let i = 0; i < 200; i++) h.record(1000);
    for (let i = 1; i <= 200; i++) h.record(i);
    expect(h.length).toBe(200);
    expect(h.percentiles()).toEqual({ p50: 100, p95: 190, p99: 198 });
  });
});

describe('MetricsService (S16, A-207)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('tickMs p50/p95/p99 từ thời lượng tick; đếm chậm (> 25 ms) và quá hạn (> 50 ms)', () => {
    const { metrics } = setup();
    for (let i = 1; i <= 100; i++) metrics.recordTick(i, 0);
    const s = metrics.snapshot(1_000);
    expect(s.tickMs).toEqual({ p50: 50, p95: 95, p99: 99 });
    expect(s.ticks).toEqual({ ran: 100, skipped: 0, slow: 75, overrun: 50 });
  });

  it('tickHz = tick đã chạy ÷ số giây của cửa sổ, không tính tick bị bỏ', () => {
    const { metrics, clock } = setup();
    metrics.rollWindow(0);
    for (let i = 0; i < 180; i++) metrics.recordTick(2, 1);
    metrics.recordSkipped(20);
    clock.t = 10_000;
    const s = metrics.snapshot();
    expect(s.tickHz).toBe(18);
    expect(s.ticks.skipped).toBe(20);
    metrics.rollWindow(10_000);
    expect(metrics.snapshot(11_000).ticks.ran).toBe(0);
  });

  it('rooms/entitiesByRoom chỉ tính khu có người; sockets lấy từ namespace', () => {
    const { metrics, instances, transport } = setup({ MAP_INSTANCE_CAPACITY: '1' });
    const dawn = instances.reserve('dawn_village');
    if (dawn === null) throw new Error('thiếu khu');
    addEntity(dawn, 1);
    const dawn2 = instances.reserve('dawn_village');
    if (dawn2 === null) throw new Error('thiếu khu');
    addEntity(dawn2, 2);
    transport.attach({
      sockets: new Map([
        ['s1', {}],
        ['s2', {}],
      ]),
    } as unknown as GameNamespace);
    const s = metrics.snapshot(1);
    expect(s.rooms).toBe(2);
    expect(s.entitiesByRoom).toEqual({ 'map:dawn_village:1': 1, 'map:dawn_village:2': 1 });
    expect(s.sockets).toBe(2);
  });

  it('chỉ ở development: mỗi METRICS_LOG_INTERVAL_MS ghi một dòng `metrics` kèm tickHz rồi mở cửa sổ mới', () => {
    vi.useFakeTimers();
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const dev = setup({ NODE_ENV: 'development', METRICS_LOG_INTERVAL_MS: '10000' });
    dev.metrics.onApplicationBootstrap();
    for (let i = 0; i < 200; i++) dev.metrics.recordTick(1, 0);
    dev.clock.t = 10_000;
    vi.advanceTimersByTime(10_000);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toMatchObject({ msg: 'metrics', tickHz: 20, ticks: { ran: 200 }, rooms: 0 });
    expect(dev.metrics.snapshot().ticks.ran).toBe(0);
    dev.metrics.onApplicationShutdown();
    vi.advanceTimersByTime(30_000);
    expect(log).toHaveBeenCalledTimes(1);

    const test = setup({ NODE_ENV: 'test' });
    test.metrics.onApplicationBootstrap();
    vi.advanceTimersByTime(60_000);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('đếm input bị bỏ do tràn hàng đợi', () => {
    const { metrics } = setup();
    metrics.countInputQueueDrop();
    metrics.countInputQueueDrop();
    expect(metrics.inputQueueDrops).toBe(2);
  });
});

/** Socket giả: `conn` phát `packetCreate`/`packet` như engine.io; `drop()` phát `disconnect` của socket. */
type FakeSocket = GameSocket & { conn: EventEmitter; drop(): void };

function fakeSocket(id: string, eid: number): FakeSocket {
  const hub = new EventEmitter();
  return Object.assign(hub, {
    id,
    data: { eid },
    conn: new EventEmitter(),
    drop: () => hub.emit('disconnect'),
  }) as unknown as FakeSocket;
}

const queued = (lifecycle: string, readyReceived: boolean, depth: number): PlayerEntity =>
  ({
    lifecycle,
    readyReceived,
    input: { queue: Array.from({ length: depth }, (_, i) => [i + 1, 0]) },
  }) as unknown as PlayerEntity;

describe('MetricsService — byte, hàng đợi, endpoint (P1-35)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('ngoài development: không đo byte, không lấy mẫu hàng đợi', () => {
    const { metrics } = setup({ NODE_ENV: 'test' });
    const socket = fakeSocket('s1', 1);
    metrics.trackSocket(socket);
    metrics.sampleInputQueues([queued('ACTIVE', true, 3)]);
    expect(socket.conn.listenerCount('packetCreate')).toBe(0);
    expect(metrics.devSnapshot(false).totals.inputQueueDepthCounts.every((c) => c === 0)).toBe(true);
  });

  it('dòng log `metrics` có byte, độ sâu hàng đợi p95, input bị bỏ và snapshot bị bỏ của cửa sổ', () => {
    vi.useFakeTimers();
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const dev = setup({ NODE_ENV: 'development', METRICS_LOG_INTERVAL_MS: '10000' });
    dev.metrics.onApplicationBootstrap();
    const socket = fakeSocket('s1', 7);
    dev.metrics.trackSocket(socket);
    socket.conn.emit('packetCreate', { type: 'message', data: 'x'.repeat(99) }); // 100 + 2
    socket.conn.emit('packet', { type: 'message', data: 'y'.repeat(29) }); // 30 + 6
    dev.metrics.sampleInputQueues([queued('ACTIVE', true, 1), queued('LOADING', false, 9), queued('ACTIVE', false, 9)]);
    dev.metrics.countInputQueueDrop();
    dev.outbound.snapshotsSkipped = 2;
    dev.clock.t = 10_000;
    vi.advanceTimersByTime(10_000);
    expect(log.mock.calls[0]?.[0]).toMatchObject({
      msg: 'metrics',
      bytesSent: { total: 102, perClientPerSec: 10.2 },
      bytesRecv: { total: 36, perClientPerSec: 3.6 },
      inputQueueDepthP95: 1,
      inputQueueDropped: 1,
      snapshotsSkipped: 2,
    });
    expect(dev.metrics.snapshot()).toMatchObject({
      bytesSent: { total: 102 },
      snapshotsSkipped: 0,
      inputQueueDropped: 0,
    });
    dev.metrics.onApplicationShutdown();
  });

  it('devSnapshot: cửa sổ trượt từ bản chụp cũ nhất (≈ 10 s), đúng schema, không làm lệch cửa sổ log', () => {
    const { metrics, clock } = setup({ NODE_ENV: 'development' });
    metrics.rollWindow(0);
    expect(metrics.devSnapshot(false)).toMatchObject({ windowMs: 0, tickHz: 0 });
    for (let i = 0; i <= 380; i += 1) {
      clock.t = i * 50;
      metrics.recordTick(i % 100 === 0 ? 30 : 1, 1);
    }
    const r = metrics.devSnapshot(false);
    expect(DevMetricsResponseSchema.safeParse(r).error).toBeUndefined();
    expect(r.windowMs).toBe(10_000); // bản chụp mỗi 1 s từ 0 tới 19 s, giữ 11 bản: cũ nhất lúc 9 s
    expect(r.tickHz).toBe(20);
    expect(r.tickCounts).toEqual({ ran: 200, skipped: 0, slow: 2, overrun: 0 });
    expect(r.totals).toMatchObject({ ticksRan: 381, ticksSlow: 4, monoMs: 19_000 });
    expect(r.clients).toBeUndefined();
    expect(metrics.snapshot().ticks.ran).toBe(381);
  });

  it('devSnapshot(true): số đo từng socket đang mở; socket đã ngắt rời danh sách, tổng giữ byte', () => {
    const { metrics, clock } = setup({ NODE_ENV: 'development' });
    const a = fakeSocket('a', 3);
    const b = fakeSocket('b', 4);
    metrics.trackSocket(a);
    clock.t = 1_000;
    metrics.trackSocket(b);
    a.conn.emit('packetCreate', { type: 'ping' });
    b.conn.emit('packet', { type: 'message', data: '2/game,["move:input",[1,1]]' });
    clock.t = 3_000;
    const r = metrics.devSnapshot(true);
    expect(r.clients).toEqual([
      { eid: 3, connectedMs: 3_000, bytesSent: 3, bytesRecv: 0, packetsSent: 1, packetsRecv: 0 },
      {
        eid: 4,
        connectedMs: 2_000,
        bytesSent: 0,
        bytesRecv: engineFrameBytes('2/game,["move:input",[1,1]]', true),
        packetsSent: 0,
        packetsRecv: 1,
      },
    ]);
    a.drop();
    clock.t = 4_000;
    const after = metrics.devSnapshot(true);
    expect(after.clients?.map((c) => c.eid)).toEqual([4]);
    expect(after.totals).toMatchObject({ bytesSent: 3, packetsRecv: 1, clientMs: 3_000 + 3_000 });
  });
});

// Dữ liệu mẫu cho unit test của @dw/load-bot (không dùng ở lượt chạy thật).
import { INPUT_QUEUE_MAX } from '@dw/shared';
import type { MetricsSample } from '../analysis';
import type { LoadArgs } from '../cli-args';
import type { DevMetrics } from '../rest-client';

export type Totals = DevMetrics['totals'];

export function totals(over: Partial<Totals> = {}): Totals {
  return {
    monoMs: 0,
    ticksRan: 0,
    ticksSkipped: 0,
    ticksSlow: 0,
    ticksOverrun: 0,
    bytesSent: 0,
    bytesRecv: 0,
    packetsSent: 0,
    packetsRecv: 0,
    clientMs: 0,
    snapshotsSkipped: 0,
    inputQueueDropped: 0,
    inputQueueDepthCounts: Array.from({ length: INPUT_QUEUE_MAX + 1 }, () => 0),
    ...over,
  };
}

export interface ClientBytes {
  eid: number;
  bytesSent: number;
  bytesRecv: number;
}

export function metrics(t: Partial<Totals>, clients: ClientBytes[] = [], cpuUs = 0): DevMetrics {
  return {
    sampledAt: '2026-12-16T00:00:00.000Z',
    windowMs: 10_000,
    tickHz: 20,
    tickMs: { p50: 2, p95: 4, p99: 6 },
    tickCounts: { ran: 200, skipped: 0, slow: 0, overrun: 0 },
    sockets: clients.length,
    rooms: 1,
    entitiesByRoom: { 'map:dawn_village:1': clients.length },
    bytesSent: { total: 0, perClientPerSec: 0 },
    bytesRecv: { total: 0, perClientPerSec: 0 },
    inputQueueDepthP95: 0,
    inputQueueDropped: 0,
    snapshotsSkipped: 0,
    process: { rssBytes: 100_000_000, heapUsedBytes: 50_000_000, cpuUserUs: cpuUs, cpuSystemUs: 0 },
    totals: totals(t),
    clients: clients.map((c) => ({ ...c, connectedMs: 1000, packetsSent: 0, packetsRecv: 0 })),
  };
}

/** Mẫu metrics tại `atMs` (đồng hồ bot) với bộ đếm của bot theo eid. */
export function sample(
  atMs: number,
  res: DevMetrics,
  bots: Record<number, { down: number; up: number }> = {},
): MetricsSample {
  return { atMs, res, bots: new Map(Object.entries(bots).map(([k, v]) => [Number(k), v])) };
}

export function args(over: Partial<LoadArgs> = {}): LoadArgs {
  return {
    count: 20,
    map: 'dawn_village',
    durationSec: 300,
    spreadPx: 600,
    seed: 1,
    warmupSec: 10,
    rampMs: 250,
    pollMs: 1000,
    chatEverySec: 30,
    observer: 'desktop',
    cpuThrottle: 4,
    server: null,
    client: null,
    out: null,
    headed: false,
    ...over,
  };
}

import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import { INPUT_QUEUE_MAX } from '../constants/net';
import {
  DevMetricsClientSchema,
  DevMetricsQuerySchema,
  DevMetricsResponseSchema,
  DevMetricsTotalsSchema,
} from './dev-metrics-schemas';
import { countsPercentile, diffCounts, diffDevMetricsTotals } from './dev-metrics-window';
import type { DevMetricsClient, DevMetricsResponse, DevMetricsTotals } from './rest-payloads';

function totals(over: Partial<DevMetricsTotals> = {}): DevMetricsTotals {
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

function response(over: Partial<DevMetricsResponse> = {}): DevMetricsResponse {
  return {
    sampledAt: '2026-12-14T08:00:00.000Z',
    windowMs: 10_000,
    tickHz: 20,
    tickMs: { p50: 0.4, p95: 1.2, p99: 2.5 },
    tickCounts: { ran: 200, skipped: 0, slow: 0, overrun: 0 },
    sockets: 2,
    rooms: 1,
    entitiesByRoom: { 'map:dawn_village:1': 2 },
    bytesSent: { total: 123_456, perClientPerSec: 1_800.5 },
    bytesRecv: { total: 23_456, perClientPerSec: 790 },
    inputQueueDepthP95: 1,
    inputQueueDropped: 0,
    snapshotsSkipped: 0,
    process: { rssBytes: 150_000_000, heapUsedBytes: 60_000_000, cpuUserUs: 1_000_000, cpuSystemUs: 200_000 },
    totals: totals({ monoMs: 12_345.6, ticksRan: 400 }),
    ...over,
  };
}

describe('countsPercentile / diffCounts', () => {
  it('nearest-rank trên phân bố dạng đếm; rỗng → 0', () => {
    expect(countsPercentile([], 95)).toBe(0);
    expect(countsPercentile([0, 0, 0], 95)).toBe(0);
    expect(countsPercentile([5, 95], 95)).toBe(1);
    expect(countsPercentile([96, 4], 95)).toBe(0);
    expect(countsPercentile([94, 5, 1], 95)).toBe(1);
    expect(countsPercentile([94, 0, 6], 95)).toBe(2);
    expect(countsPercentile([0, 0, 1], 50)).toBe(2);
  });

  it('diffCounts trừ từng phần tử, thiếu = 0, không âm', () => {
    expect(diffCounts([1, 2, 3], [4, 2, 1, 7])).toEqual([3, 0, 0, 7]);
  });
});

describe('diffDevMetricsTotals (A-207, P1-35)', () => {
  it('tickHz = tick đã chạy ÷ giây, không tính tick bị bỏ; byte mỗi client-giây', () => {
    const from = totals({ monoMs: 1_000, ticksRan: 100, bytesSent: 5_000, bytesRecv: 1_000, clientMs: 4_000 });
    const to = totals({
      monoMs: 11_000,
      ticksRan: 280,
      ticksSkipped: 20,
      ticksSlow: 3,
      ticksOverrun: 1,
      bytesSent: 45_000,
      bytesRecv: 9_000,
      packetsSent: 400,
      packetsRecv: 200,
      clientMs: 24_000, // 2 client × 10 s
      snapshotsSkipped: 2,
      inputQueueDropped: 5,
    });
    const w = diffDevMetricsTotals(from, to);
    expect(w.windowMs).toBe(10_000);
    expect(w.tickHz).toBe(18);
    expect(w.tickCounts).toEqual({ ran: 180, skipped: 20, slow: 3, overrun: 1 });
    expect(w.bytesSentPerClientPerSec).toBe(2_000);
    expect(w.bytesRecvPerClientPerSec).toBe(400);
    expect(w).toMatchObject({ bytesSent: 40_000, packetsSent: 400, snapshotsSkipped: 2, inputQueueDropped: 5 });
  });

  it('cửa sổ rỗng hoặc không có client: tốc độ 0, không chia cho 0', () => {
    const t = totals({ monoMs: 5_000, bytesSent: 100 });
    const w = diffDevMetricsTotals(t, t);
    expect(w).toMatchObject({ windowMs: 0, tickHz: 0, bytesSentPerClientPerSec: 0, inputQueueDepthP95: 0 });
  });

  it('inputQueueDepthP95 trên phần đếm của cửa sổ, không phải từ lúc khởi động', () => {
    const before = totals();
    before.inputQueueDepthCounts[3] = 1_000; // khựng lúc trước cửa sổ
    const after = totals({ monoMs: 10_000 });
    after.inputQueueDepthCounts = [...before.inputQueueDepthCounts];
    after.inputQueueDepthCounts[1] = 190;
    after.inputQueueDepthCounts[2] = 10;
    expect(diffDevMetricsTotals(before, after).inputQueueDepthP95).toBe(1);
    after.inputQueueDepthCounts[2] = 11;
    expect(diffDevMetricsTotals(before, after).inputQueueDepthP95).toBe(2);
  });
});

describe('DevMetricsQuerySchema', () => {
  it.each<[unknown, boolean]>([
    [{}, true],
    [{ clients: '1' }, true],
    [{ clients: '0' }, true],
    [{ clients: '2' }, false],
    [{ clients: 1 }, false],
    [{ verbose: '1' }, false],
  ])('%j → hợp lệ: %s', (q, valid) => {
    expect(DevMetricsQuerySchema.safeParse(q).success).toBe(valid);
  });
});

describe('DevMetricsResponseSchema', () => {
  it('nhận mẫu đầy đủ, có và không có clients', () => {
    expect(DevMetricsResponseSchema.safeParse(response()).error).toBeUndefined();
    const clients: DevMetricsClient[] = [
      { eid: 7, connectedMs: 1_500.25, bytesSent: 900, bytesRecv: 300, packetsSent: 30, packetsRecv: 10 },
    ];
    expect(DevMetricsResponseSchema.safeParse(response({ clients })).error).toBeUndefined();
  });

  it.each<[string, unknown]>([
    ['thừa khoá cấp trên', { ...response(), extra: 1 }],
    ['thừa khoá trong totals', { ...response(), totals: { ...totals(), accountId: 'x' } }],
    ['thiếu bytesRecv', { ...response(), bytesRecv: undefined }],
    ['độ dài inputQueueDepthCounts sai', { ...response(), totals: totals({ inputQueueDepthCounts: [1, 2] }) }],
    ['byte âm', { ...response(), bytesSent: { total: -1, perClientPerSec: 0 } }],
    ['sampledAt không phải ISO', { ...response(), sampledAt: 'hôm nay' }],
  ])('từ chối %s', (_label, v) => {
    expect(DevMetricsResponseSchema.safeParse(v).success).toBe(false);
  });

  it('kiểu suy ra từ schema khớp interface của rest-payloads', () => {
    expectTypeOf<z.infer<typeof DevMetricsTotalsSchema>>().toEqualTypeOf<DevMetricsTotals>();
    expectTypeOf<z.infer<typeof DevMetricsClientSchema>>().toEqualTypeOf<DevMetricsClient>();
    type Inferred = z.infer<typeof DevMetricsResponseSchema>;
    expectTypeOf<Omit<Inferred, 'clients'>>().toEqualTypeOf<Omit<DevMetricsResponse, 'clients'>>();
    expectTypeOf<DevMetricsResponse>().toMatchTypeOf<Inferred>();
  });
});

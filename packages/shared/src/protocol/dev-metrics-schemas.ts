// Zod schema của `GET /api/dev/metrics` (P1-35, PROTOCOL.md mục 10.5): query (server validate, thừa khoá → 400
// VALIDATION_FAILED) và phản hồi chặt (`.strict()`) để test integration và `tools/load-bot` kiểm đúng hợp đồng.
import { z } from 'zod';
import { INPUT_QUEUE_MAX } from '../constants/net';

const count = (): z.ZodNumber => z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const amount = (): z.ZodNumber => z.number().finite().min(0);
const ROOM_KEY_MAX_LEN = 64;

export const DevMetricsQuerySchema = z.object({ clients: z.enum(['0', '1']).optional() }).strict();

const DevTickCountsSchema = z.object({ ran: count(), skipped: count(), slow: count(), overrun: count() }).strict();

const DevByteCounterSchema = z.object({ total: count(), perClientPerSec: amount() }).strict();

export const DevMetricsTotalsSchema = z
  .object({
    monoMs: amount(),
    ticksRan: count(),
    ticksSkipped: count(),
    ticksSlow: count(),
    ticksOverrun: count(),
    bytesSent: count(),
    bytesRecv: count(),
    packetsSent: count(),
    packetsRecv: count(),
    clientMs: amount(),
    snapshotsSkipped: count(),
    inputQueueDropped: count(),
    inputQueueDepthCounts: z.array(count()).length(INPUT_QUEUE_MAX + 1),
  })
  .strict();

export const DevMetricsClientSchema = z
  .object({
    eid: count(),
    connectedMs: amount(),
    bytesSent: count(),
    bytesRecv: count(),
    packetsSent: count(),
    packetsRecv: count(),
  })
  .strict();

const DevProcessMetricsSchema = z
  .object({ rssBytes: count(), heapUsedBytes: count(), cpuUserUs: count(), cpuSystemUs: count() })
  .strict();

export const DevMetricsResponseSchema = z
  .object({
    sampledAt: z.string().datetime(),
    windowMs: amount(),
    tickHz: amount(),
    tickMs: z.object({ p50: amount(), p95: amount(), p99: amount() }).strict(),
    tickCounts: DevTickCountsSchema,
    sockets: count(),
    rooms: count(),
    entitiesByRoom: z.record(z.string().max(ROOM_KEY_MAX_LEN), count()),
    bytesSent: DevByteCounterSchema,
    bytesRecv: DevByteCounterSchema,
    inputQueueDepthP95: count(),
    inputQueueDropped: count(),
    snapshotsSkipped: count(),
    process: DevProcessMetricsSchema,
    totals: DevMetricsTotalsSchema,
    clients: z.array(DevMetricsClientSchema).optional(),
  })
  .strict();

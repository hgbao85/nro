// Tổng hợp số đo thô của lượt tải thành các mục `server`, `bots`, `agreement` của báo cáo (P1-35, P1-53). Hàm thuần:
// đầu vào là các mẫu `GET /api/dev/metrics?clients=1` trong cửa sổ đo (kèm bộ đếm byte của bot đọc ngay lúc nhận phản
// hồi) và kết quả từng bot; không I/O. Mọi giá trị được so với ngưỡng đều giữ nguyên, không làm tròn.
import { diffDevMetricsTotals, type DevMetricsWindow } from '@dw/shared';
import type { DevMetrics } from './rest-client';
import type { AgreementReport, BotResult, BotsReport, Incident, ServerReport, ServerWindowReport } from './report';
import { consecutiveWindows, p99WithinLimit, relDiff, round1, round3, summarize } from './stats';
import { TICK_WINDOW_MS } from './thresholds';

export interface ByteCounters {
  down: number;
  up: number;
}

export interface MetricsSample {
  /** `Date.now()` của tiến trình bot lúc nhận phản hồi. */
  atMs: number;
  res: DevMetrics;
  /** eid → bộ đếm byte của bot đọc ngay lúc nhận phản hồi. */
  bots: ReadonlyMap<number, ByteCounters>;
}

export interface BotRaw {
  index: number;
  username: string;
  eid: number | null;
  /** Số `world:snapshot` nhận trong cửa sổ đo, và số snapshot mà chính bot đang di chuyển. */
  snapshots: number;
  movingSnapshots: number;
  /** Byte lớn nhất trong một giây của cửa sổ đo. */
  maxDownPerSec: number;
  maxUpPerSec: number;
  chat: { sent: number; ok: number; rejected: number };
}

/**
 * Cửa sổ của báo cáo. tickHz và B/s mỗi client-giây tính lại từ số đếm thô, KHÔNG làm tròn (bản làm tròn 0,1 của
 * `diffDevMetricsTotals` có thể đẩy 18,96 Hz thành 19,0 và lọt ngưỡng).
 */
export function toWindowReport(w: DevMetricsWindow): ServerWindowReport {
  const perClientSec = (bytes: number): number => (w.clientMs > 0 ? (bytes * 1000) / w.clientMs : 0);
  return {
    windowMs: w.windowMs,
    tickHz: w.windowMs > 0 ? (w.tickCounts.ran * 1000) / w.windowMs : 0,
    ran: w.tickCounts.ran,
    skipped: w.tickCounts.skipped,
    slow: w.tickCounts.slow,
    overrun: w.tickCounts.overrun,
    p99Ok: p99WithinLimit(w.tickCounts.ran, w.tickCounts.slow),
    bytesSentPerClientPerSec: perClientSec(w.bytesSent),
    bytesRecvPerClientPerSec: perClientSec(w.bytesRecv),
    inputQueueDepthP95: w.inputQueueDepthP95,
    inputQueueDropped: w.inputQueueDropped,
    snapshotsSkipped: w.snapshotsSkipped,
  };
}

function maxOf(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

export function analyzeServer(samples: readonly MetricsSample[], pollFailures: number): ServerReport {
  const first = samples[0];
  const last = samples[samples.length - 1];
  const windows = consecutiveWindows(
    samples.map((s) => ({ totals: s.res.totals })),
    TICK_WINDOW_MS,
  ).map(toWindowReport);
  const whole =
    first !== undefined && last !== undefined && samples.length >= 2
      ? toWindowReport(diffDevMetricsTotals(first.res.totals, last.res.totals))
      : null;
  let cpu: number | null = null;
  if (first !== undefined && last !== undefined && last.res.totals.monoMs > first.res.totals.monoMs) {
    const usedUs =
      last.res.process.cpuUserUs +
      last.res.process.cpuSystemUs -
      (first.res.process.cpuUserUs + first.res.process.cpuSystemUs);
    cpu = round1((usedUs / 1000 / (last.res.totals.monoMs - first.res.totals.monoMs)) * 100);
  }
  return {
    samples: samples.length,
    pollFailures,
    windows,
    whole,
    tickHzWindows: summarize(windows.map((w) => w.tickHz)),
    tickMsP99Endpoint: summarize(samples.map((s) => s.res.tickMs.p99)),
    cpuPercentOfOneCore: cpu,
    rssMaxBytes: maxOf(samples.map((s) => s.res.process.rssBytes)),
    heapUsedMaxBytes: maxOf(samples.map((s) => s.res.process.heapUsedBytes)),
    socketsMax: maxOf(samples.map((s) => s.res.sockets)) ?? 0,
    entitiesByRoom: last?.res.entitiesByRoom ?? {},
  };
}

/** Byte server ↔ client của `eid` giữa hai mẫu (cần `?clients=1` ở cả hai); không có → null. */
function serverBytes(start: MetricsSample, end: MetricsSample, eid: number): ByteCounters | null {
  const a = start.res.clients?.find((c) => c.eid === eid);
  const b = end.res.clients?.find((c) => c.eid === eid);
  if (a === undefined || b === undefined) return null;
  return { down: b.bytesSent - a.bytesSent, up: b.bytesRecv - a.bytesRecv };
}

function botBytes(start: MetricsSample, end: MetricsSample, eid: number): ByteCounters | null {
  const a = start.bots.get(eid);
  const b = end.bots.get(eid);
  if (a === undefined || b === undefined) return null;
  return { down: b.down - a.down, up: b.up - a.up };
}

export interface BotsAnalysis {
  bots: BotsReport;
  agreement: AgreementReport;
}

export function analyzeBots(
  start: MetricsSample,
  end: MetricsSample,
  raws: readonly BotRaw[],
  incidents: readonly Incident[],
  socketErrors: Readonly<Record<string, number>>,
): BotsAnalysis {
  const windowSec = Math.max(0.001, (end.atMs - start.atMs) / 1000);
  const perBot: BotResult[] = [];
  const sum = { server: { down: 0, up: 0 }, bots: { down: 0, up: 0 } };
  let matched = 0;
  const maxRel = { down: 0, up: 0 };
  for (const raw of raws) {
    const bot = raw.eid === null ? null : botBytes(start, end, raw.eid);
    const server = raw.eid === null ? null : serverBytes(start, end, raw.eid);
    const own = bot ?? { down: 0, up: 0 };
    let rel: { down: number; up: number } | null = null;
    if (bot !== null && server !== null) {
      matched += 1;
      sum.server.down += server.down;
      sum.server.up += server.up;
      sum.bots.down += bot.down;
      sum.bots.up += bot.up;
      rel = { down: relDiff(server.down, bot.down), up: relDiff(server.up, bot.up) };
      maxRel.down = Math.max(maxRel.down, relDiff(server.down, bot.down));
      maxRel.up = Math.max(maxRel.up, relDiff(server.up, bot.up));
    }
    perBot.push({
      index: raw.index,
      username: raw.username,
      eid: raw.eid,
      bot: own,
      server,
      relDiff: rel,
      downPerSec: own.down / windowSec,
      upPerSec: own.up / windowSec,
      downPerSecMax1s: raw.maxDownPerSec,
      upPerSecMax1s: raw.maxUpPerSec,
      snapshotsPerSec: round1(raw.snapshots / windowSec),
      movingFraction: raw.snapshots === 0 ? 0 : round3(raw.movingSnapshots / raw.snapshots),
      chat: raw.chat,
    });
  }
  const entered = perBot.filter((b) => b.eid !== null);
  return {
    bots: {
      count: raws.length,
      entered: entered.length,
      perBot,
      downPerSec: summarize(entered.map((b) => b.downPerSec)),
      upPerSec: summarize(entered.map((b) => b.upPerSec)),
      snapshotsPerSec: summarize(entered.map((b) => b.snapshotsPerSec)),
      incidents: [...incidents],
      socketErrors: { ...socketErrors },
    },
    agreement: {
      botsMatched: matched,
      down: { server: sum.server.down, bots: sum.bots.down, relDiff: relDiff(sum.server.down, sum.bots.down) },
      up: { server: sum.server.up, bots: sum.bots.up, relDiff: relDiff(sum.server.up, sum.bots.up) },
      perBotMaxRelDiff: maxRel,
    },
  };
}

// Gộp dữ liệu "trang khựng" của NT1-23 thành khối báo cáo (QA-P1-18, CHỈ ĐỂ BÁO CÁO, không ngưỡng, không loại mẫu):
// chi tiết vi phạm của bộ đo trong client (`smoothness.violationLog`, mốc giờ hệ thống), tác vụ dài / LoAF / nhịp rAF /
// trễ hẹn giờ / message mỗi giây của từng trang (support/long-tasks.ts), heap và mức bận luồng chính qua CDP, trễ của
// tiến trình test (support/stall-samplers.ts), và khoảng trống frame của bộ lấy mẫu (support/smooth-sampler.ts). Với
// mỗi cụm vi phạm (của trang NÀO cũng vậy), lấy đủ chi tiết của CẢ HAI trang trong ±1,5 s quanh cụm, để thấy lúc đó
// từng luồng chính đang làm gì. Dòng tóm tắt in ra bảng số đo: support/stall-lines.ts.
import type { DwDebugViolationLog } from '../../apps/client/src/game/debug/debug-types';
import type { ProbeLoaf, StallProbeDump } from './long-tasks';
import type { SmoothRecord } from './smooth-sampler';
import type { CdpSample, ProcessLagSecond } from './stall-samplers';
import {
  sharedStalls,
  windowStats,
  windowTimeline,
  type EpochWindow,
  type RafStall,
  type SharedStall,
} from './stall-window';

export const CONTEXT_MS = 1_500;
const MAX_CLUSTERS = 12;
const LONGEST_N = 10;
const FRAME_GAP_MS = 50;
const LIST_MAX = 40;

export type PageLabel = 'A' | 'B';
export type Kind = 'a' | 'b' | 'c' | 'd';

export interface StallPageInput {
  label: PageLabel;
  log: DwDebugViolationLog;
  over: Record<string, number>;
  probe: StallProbeDump | null;
  cdp: readonly CdpSample[] | null;
  records: readonly SmoothRecord[];
}

/** Một vi phạm trên trục giờ hệ thống: điểm (a, b, d) hoặc cửa sổ (c). */
export interface ViolationPoint {
  page: PageLabel;
  kind: Kind;
  from: number;
  to: number;
  value: number;
  detail: DwDebugViolationLog[keyof Omit<DwDebugViolationLog, 'cap'>][number];
}

export interface CdpRow {
  at: number;
  rttMs: number;
  heapUsedMb: number;
  /** ms bận của luồng chính từ mẫu trước (null ở mẫu đầu). */
  taskMs: number | null;
  scriptMs: number | null;
  layoutStyleMs: number | null;
}

export interface PageContext {
  longtasks: { startEpochMs: number; durMs: number }[];
  loafs: (ProbeLoaf & { startEpochMs: number })[];
  seconds: {
    epochMs: number;
    raf: number;
    rafGapMax: number;
    rafGapAtEpochMs: number;
    rafStampGapMax: number;
    rafClockSplits: number;
    rafClockSplitMax: number;
    lagMax: number;
    msgs: number;
    snaps: number;
    msgGapMax: number;
  }[];
  cdp: CdpRow[];
  frames: {
    count: number;
    maxGapMs: number | null;
    missed: number;
    gaps: { endEpochMs: number; gapMs: number }[];
  } | null;
}

export interface Cluster {
  from: number;
  to: number;
  violations: ViolationPoint[];
  pages: Record<PageLabel, PageContext>;
  processLag: ProcessLagSecond[];
}

export function violationPoints(p: StallPageInput): ViolationPoint[] {
  const out: ViolationPoint[] = [];
  const page = p.label;
  for (const v of p.log.delay)
    out.push({ page, kind: 'a', from: v.epochMs, to: v.epochMs, value: v.delayMs, detail: v });
  for (const v of p.log.step) out.push({ page, kind: 'b', from: v.epochMs, to: v.epochMs, value: v.px, detail: v });
  for (const v of p.log.fps)
    out.push({ page, kind: 'c', from: v.startEpochMs, to: v.endEpochMs, value: v.fps, detail: v });
  for (const v of p.log.drift) out.push({ page, kind: 'd', from: v.epochMs, to: v.epochMs, value: v.px, detail: v });
  return out;
}

export function cdpRows(samples: readonly CdpSample[] | null): CdpRow[] {
  if (samples === null) return [];
  return samples.map((s, i) => {
    const prev = i > 0 ? samples[i - 1] : undefined;
    const d = (k: 'taskS' | 'scriptS'): number | null => (prev === undefined ? null : (s[k] - prev[k]) * 1_000);
    const ls = prev === undefined ? null : (s.layoutS + s.styleS - prev.layoutS - prev.styleS) * 1_000;
    return {
      at: s.at,
      rttMs: s.rttMs,
      heapUsedMb: s.heapUsedMb,
      taskMs: d('taskS'),
      scriptMs: d('scriptS'),
      layoutStyleMs: ls,
    };
  });
}

function frameContext(p: StallPageInput, lo: number, hi: number): PageContext['frames'] {
  const origin = p.probe?.timeOrigin ?? null;
  const at = (r: SmoothRecord): number => (origin === null ? r.w : origin + r.t);
  const inRange = p.records.filter((r) => at(r) >= lo && at(r) <= hi);
  if (inRange.length === 0) return null;
  let maxGapMs: number | null = null;
  let missed = 0;
  const gaps: { endEpochMs: number; gapMs: number }[] = [];
  for (let i = 1; i < inRange.length; i++) {
    const a = inRange[i - 1];
    const b = inRange[i];
    if (a === undefined || b === undefined) continue;
    const gap = b.t - a.t;
    maxGapMs = maxGapMs === null ? gap : Math.max(maxGapMs, gap);
    missed += Math.max(0, b.f - a.f - 1);
    if (gap > FRAME_GAP_MS && gaps.length < LIST_MAX) gaps.push({ endEpochMs: at(b), gapMs: gap });
  }
  return { count: inRange.length, maxGapMs, missed, gaps };
}

export function pageContext(p: StallPageInput, lo: number, hi: number): PageContext {
  const o = p.probe?.timeOrigin ?? 0;
  const probe = p.probe;
  const overlaps = (start: number, dur: number): boolean => o + start <= hi && o + start + dur >= lo;
  return {
    longtasks: (probe?.longtasks ?? [])
      .filter((t) => overlaps(t.start, t.dur))
      .slice(0, LIST_MAX)
      .map((t) => ({ startEpochMs: o + t.start, durMs: t.dur })),
    loafs: (probe?.loafs ?? [])
      .filter((t) => overlaps(t.start, t.dur))
      .slice(0, LIST_MAX)
      .map((t) => ({ ...t, startEpochMs: o + t.start })),
    seconds: (probe?.seconds ?? [])
      .filter((s) => overlaps(s.s * 1_000, 1_000))
      .map(({ s, rafGapAt, ...rest }) => ({ epochMs: o + s * 1_000, rafGapAtEpochMs: o + rafGapAt, ...rest })),
    cdp: cdpRows(p.cdp).filter((r) => r.at >= lo - 1_000 && r.at <= hi + 1_000),
    frames: frameContext(p, lo, hi),
  };
}

/** Gộp các vi phạm có quãng ±1,5 s chồng nhau thành cụm (tối đa 12 cụm, theo thời gian). */
export function clusterViolations(
  points: readonly ViolationPoint[],
): { from: number; to: number; violations: ViolationPoint[] }[] {
  const sorted = [...points].sort((x, y) => x.from - y.from);
  const out: { from: number; to: number; violations: ViolationPoint[] }[] = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last !== undefined && p.from - CONTEXT_MS <= last.to + CONTEXT_MS) {
      last.to = Math.max(last.to, p.to);
      if (last.violations.length < LIST_MAX) last.violations.push(p);
    } else if (out.length < MAX_CLUSTERS) {
      out.push({ from: p.from, to: p.to, violations: [p] });
    }
  }
  return out;
}

function longest<T extends { dur: number }>(list: readonly T[]): T[] {
  return [...list].sort((x, y) => y.dur - x.dur).slice(0, LONGEST_N);
}

/** Heap giảm > 1 MB giữa hai mẫu CDP liên tiếp (dấu hiệu GC lớn), 10 lần lớn nhất. */
export function heapDrops(rows: readonly CdpRow[]): { at: number; dropMb: number; fromMb: number }[] {
  const drops: { at: number; dropMb: number; fromMb: number }[] = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1];
    const b = rows[i];
    if (a !== undefined && b !== undefined && a.heapUsedMb - b.heapUsedMb > 1) {
      drops.push({ at: b.at, dropMb: a.heapUsedMb - b.heapUsedMb, fromMb: a.heapUsedMb });
    }
  }
  return drops.sort((x, y) => y.dropMb - x.dropMb).slice(0, LONGEST_N);
}

export function pageTotals(p: StallPageInput, w: EpochWindow | null): Record<string, unknown> {
  const probe = p.probe;
  const o = probe?.timeOrigin ?? 0;
  const lag = (probe?.seconds ?? []).reduce<{ epochMs: number; lagMax: number } | null>(
    (best, s) => (best === null || s.lagMax > best.lagMax ? { epochMs: o + s.s * 1_000, lagMax: s.lagMax } : best),
    null,
  );
  const rows = cdpRows(p.cdp);
  const heap = rows.map((r) => r.heapUsedMb);
  return {
    clock: probe === null ? null : { timeOrigin: probe.timeOrigin, skewMs: probe.skewMs },
    over: p.over,
    supported: probe?.supported ?? null,
    longtask: probe === null ? null : { ...probe.totals.longtask, dropped: probe.dropped.longtask },
    loaf: probe === null ? null : { ...probe.totals.loaf, dropped: probe.dropped.loaf },
    longestLongtasks: longest(probe?.longtasks ?? []).map((t) => ({ ...t, startEpochMs: o + t.start })),
    longestLoafs: longest(probe?.loafs ?? []).map((t) => ({ ...t, startEpochMs: o + t.start })),
    mainThreadLagMax: lag,
    inWindow: w === null ? null : windowStats(p, rows, w),
    timeline: w === null ? null : windowTimeline(p, w),
    cdp:
      rows.length === 0
        ? null
        : {
            samples: rows.length,
            heapMinMb: Math.min(...heap),
            heapMaxMb: Math.max(...heap),
            rttMaxMs: Math.max(...rows.map((r) => r.rttMs)),
            heapDrops: heapDrops(rows),
          },
  };
}

export interface StallReport {
  /** Cửa sổ đo (lúc đọc `before` → lúc đọc `after`, Date.now() của tiến trình test). */
  window: EpochWindow | null;
  pages: Record<PageLabel, Record<string, unknown>>;
  violations: Record<PageLabel, DwDebugViolationLog>;
  processLagMax: ProcessLagSecond | null;
  /** Trễ của tiến trình test trong cửa sổ đo: lớn nhất và 5 giây trễ nhất. */
  processLagInWindow: { maxMs: number; top: ProcessLagSecond[] } | null;
  /** Khoảng rAF ≥ 40 ms xảy ra CÙNG LÚC ở hai trang trong cửa sổ đo (khựng chung, kể cả khi chưa vượt ngưỡng). */
  sharedRafStalls: SharedStall[];
  clusters: Cluster[];
}

export function buildStallReport(
  pages: readonly StallPageInput[],
  processLag: readonly ProcessLagSecond[],
  window: EpochWindow | null,
): StallReport {
  const byLabel = (l: PageLabel): StallPageInput | undefined => pages.find((p) => p.label === l);
  const points = pages.flatMap(violationPoints);
  const empty: PageContext = { longtasks: [], loafs: [], seconds: [], cdp: [], frames: null };
  const clusters = clusterViolations(points).map((c): Cluster => {
    const lo = c.from - CONTEXT_MS;
    const hi = c.to + CONTEXT_MS;
    const ctx = (l: PageLabel): PageContext => {
      const p = byLabel(l);
      return p === undefined ? empty : pageContext(p, lo, hi);
    };
    const lag = processLag.filter((s) => s.sec * 1_000 + 1_000 > lo && s.sec * 1_000 < hi);
    return { ...c, pages: { A: ctx('A'), B: ctx('B') }, processLag: lag };
  });
  const totals = (l: PageLabel): Record<string, unknown> => {
    const p = byLabel(l);
    return p === undefined ? {} : pageTotals(p, window);
  };
  const logOf = (l: PageLabel): DwDebugViolationLog =>
    byLabel(l)?.log ?? { cap: 0, delay: [], step: [], fps: [], drift: [], snap: [] };
  const processLagMax = processLag.reduce<ProcessLagSecond | null>(
    (best, s) => (best === null || s.lagMaxMs > best.lagMaxMs ? s : best),
    null,
  );
  const stalls = (l: PageLabel): RafStall[] => {
    const p = byLabel(l);
    return p === undefined || window === null ? [] : windowStats(p, cdpRows(p.cdp), window).rafStalls;
  };
  const lagIn =
    window === null
      ? []
      : processLag.filter((x) => x.sec * 1_000 >= window.fromEpochMs && x.sec * 1_000 + 1_000 <= window.toEpochMs);
  const processLagInWindow =
    lagIn.length === 0
      ? null
      : {
          maxMs: Math.max(...lagIn.map((x) => x.lagMaxMs)),
          top: [...lagIn].sort((x, y) => y.lagMaxMs - x.lagMaxMs).slice(0, 5),
        };
  return {
    window,
    processLagInWindow,
    sharedRafStalls: sharedStalls(stalls('A'), stalls('B'), {
      a: cdpRows(byLabel('A')?.cdp ?? null),
      b: cdpRows(byLabel('B')?.cdp ?? null),
      lag: processLag,
    }),
    pages: { A: totals('A'), B: totals('B') },
    violations: { A: logOf('A'), B: logOf('B') },
    processLagMax,
    clusters,
  };
}

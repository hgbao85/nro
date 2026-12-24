// Số đo "trang khựng" RIÊNG cửa sổ đo NT1-23 (QA-P1-18, CHỈ ĐỂ BÁO CÁO): đếm tác vụ dài / LoAF, trễ hẹn giờ của luồng
// chính, nhịp rAF và message mỗi giây, khứ hồi CDP, mức bận luồng chính và số lần heap giảm, chỉ tính những gì nằm
// trong [lúc đọc `before`, lúc đọc `after`] (giờ hệ thống của tiến trình test; độ lệch giờ của trang ghi ở `clock`).
// `windowTimeline`: dãy theo giây của từng trang trong cửa sổ (null = giây không có hoạt động nào của trang: không rAF,
// không hẹn giờ, không message, tức luồng chính đứng cả giây), để thấy cả những lần tụt chưa vượt ngưỡng.
// `rafStalls`: mỗi giây có khoảng rAF ≥ 40 ms (theo lúc callback chạy; mốc giờ hệ thống của lượt rAF kết thúc khoảng
// đó), để ghép hai trang.
import type { ProbeLoaf, ProbeSecond } from './long-tasks';
import type { CdpRow, StallPageInput } from './stall-report';
import type { ProcessLagSecond } from './stall-samplers';

export interface EpochWindow {
  fromEpochMs: number;
  toEpochMs: number;
}

export interface WindowStats {
  longtasks: { count: number; maxMs: number };
  loafs: { count: number; maxMs: number; blockingMs: number };
  lagMaxMs: number | null;
  lagMaxAt: number | null;
  rafPerSecMin: number | null;
  rafPerSecMedian: number | null;
  /** Theo lúc callback rAF chạy; `rafStampGapMaxMs` theo mốc `t` của rAF, chỉ để đối chiếu. */
  rafGapMaxMs: number | null;
  rafStampGapMaxMs: number | null;
  /** Số khoảng rAF mà hai đồng hồ lệch nhau quá một vblank 60 Hz (long-tasks.ts). */
  rafClockSplits: number;
  msgsPerSecMin: number | null;
  msgGapMaxMs: number | null;
  /** Giây trọn trong cửa sổ mà trang không có mục nào (luồng chính đứng cả giây). */
  silentSeconds: number;
  cdp: { rttMaxMs: number; taskMsPerSecMax: number | null; heapDrops: number; heapDropMaxMb: number } | null;
  /** LoAF bắt đầu trong cửa sổ (tối đa 40, đủ chi tiết). */
  loafList: (ProbeLoaf & { startEpochMs: number })[];
  rafStalls: RafStall[];
}

/** Khoảng rAF ≥ RAF_STALL_MS của một giây; `endEpochMs` = lượt rAF kết thúc khoảng đó. */
export interface RafStall {
  endEpochMs: number;
  gapMs: number;
}

export const RAF_STALL_MS = 40;
/** Hai khoảng rAF dài (mỗi trang một) kết thúc cách nhau ≤ mức này được coi là cùng một lần khựng. */
const SHARED_STALL_MS = 25;
const LIST_MAX = 40;

export interface WindowTimeline {
  startEpochMs: number;
  raf: (number | null)[];
  rafGapMax: (number | null)[];
  lagMax: (number | null)[];
  msgs: (number | null)[];
  snaps: (number | null)[];
}

const round1 = (v: number): number => Math.round(v * 10) / 10;

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? hi : ((sorted[mid - 1] ?? hi) + hi) / 2;
}

/** Các giây trọn nằm trong cửa sổ (theo đồng hồ của trang); null ở giây không có mục. */
function fullSeconds(p: StallPageInput, w: EpochWindow): { startEpochMs: number; list: ProbeSecond | null }[] {
  const probe = p.probe;
  if (probe === null) return [];
  const o = probe.timeOrigin;
  const first = Math.ceil((w.fromEpochMs - o) / 1_000);
  const last = Math.floor((w.toEpochMs - o) / 1_000) - 1;
  const bySecond = new Map(probe.seconds.map((s) => [s.s, s] as const));
  const out: { startEpochMs: number; list: ProbeSecond | null }[] = [];
  for (let s = first; s <= last; s++) out.push({ startEpochMs: o + s * 1_000, list: bySecond.get(s) ?? null });
  return out;
}

export function windowStats(p: StallPageInput, rows: readonly CdpRow[], w: EpochWindow): WindowStats {
  const probe = p.probe;
  const o = probe?.timeOrigin ?? 0;
  const inside = (start: number): boolean => o + start >= w.fromEpochMs && o + start <= w.toEpochMs;
  const lts = (probe?.longtasks ?? []).filter((t) => inside(t.start));
  const loafList = (probe?.loafs ?? [])
    .filter((t) => inside(t.start))
    .slice(0, LIST_MAX)
    .map((t) => ({ ...t, startEpochMs: o + t.start }));
  const lfs = (probe?.loafs ?? []).filter((t) => inside(t.start));
  const rafStalls = (probe?.seconds ?? [])
    .filter((x) => x.rafGapMax >= RAF_STALL_MS && inside(x.rafGapAt))
    .slice(0, LIST_MAX)
    .map((x) => ({ endEpochMs: o + x.rafGapAt, gapMs: round1(x.rafGapMax) }));
  const secs = fullSeconds(p, w);
  const present = secs.flatMap((s) => (s.list === null ? [] : [{ ...s.list, at: s.startEpochMs }]));
  const lag = present.reduce<{ v: number; at: number } | null>(
    (b, s) => (b === null || s.lagMax > b.v ? { v: s.lagMax, at: s.at } : b),
    null,
  );
  const maxOf = (xs: readonly number[]): number | null => (xs.length === 0 ? null : Math.max(...xs));
  const minOf = (xs: readonly number[]): number | null => (xs.length === 0 ? null : Math.min(...xs));
  const cdpIn = rows.filter((r) => r.at >= w.fromEpochMs && r.at <= w.toEpochMs);
  let heapDrops = 0;
  let heapDropMaxMb = 0;
  for (let i = 1; i < cdpIn.length; i++) {
    const drop = (cdpIn[i - 1]?.heapUsedMb ?? 0) - (cdpIn[i]?.heapUsedMb ?? 0);
    if (drop > 1) heapDrops += 1;
    heapDropMaxMb = Math.max(heapDropMaxMb, drop);
  }
  return {
    longtasks: { count: lts.length, maxMs: maxOf(lts.map((t) => t.dur)) ?? 0 },
    loafs: {
      count: lfs.length,
      maxMs: maxOf(lfs.map((t) => t.dur)) ?? 0,
      blockingMs: lfs.reduce((sum, t) => sum + t.blocking, 0),
    },
    lagMaxMs: lag?.v ?? null,
    lagMaxAt: lag?.at ?? null,
    rafPerSecMin: minOf(present.map((s) => s.raf)),
    rafPerSecMedian: median(present.map((s) => s.raf)),
    rafGapMaxMs: maxOf(present.map((s) => s.rafGapMax)),
    rafStampGapMaxMs: maxOf(present.map((s) => s.rafStampGapMax)),
    rafClockSplits: present.reduce((sum, s) => sum + s.rafClockSplits, 0),
    msgsPerSecMin: minOf(present.map((s) => s.msgs)),
    msgGapMaxMs: maxOf(present.map((s) => s.msgGapMax)),
    silentSeconds: secs.length - present.length,
    cdp:
      cdpIn.length === 0
        ? null
        : {
            rttMaxMs: Math.max(...cdpIn.map((r) => r.rttMs)),
            taskMsPerSecMax: maxOf(cdpIn.flatMap((r) => (r.taskMs === null ? [] : [r.taskMs]))),
            heapDrops,
            heapDropMaxMb: round1(heapDropMaxMb),
          },
    loafList,
    rafStalls,
  };
}

export function windowTimeline(p: StallPageInput, w: EpochWindow): WindowTimeline | null {
  const secs = fullSeconds(p, w);
  const first = secs[0];
  if (first === undefined) return null;
  const col = (k: 'raf' | 'rafGapMax' | 'lagMax' | 'msgs' | 'snaps'): (number | null)[] =>
    secs.map((s) => (s.list === null ? null : round1(s.list[k])));
  return {
    startEpochMs: first.startEpochMs,
    raf: col('raf'),
    rafGapMax: col('rafGapMax'),
    lagMax: col('lagMax'),
    msgs: col('msgs'),
    snaps: col('snaps'),
  };
}

/** Một lần khựng chung của hai trang, kèm khoảng cách tới mẫu CDP gần nhất của mỗi trang và trễ của tiến trình test. */
export interface SharedStall {
  a: RafStall;
  b: RafStall;
  cdpNearestMs: { a: number | null; b: number | null };
  processLagMs: number | null;
}

function nearest(rows: readonly CdpRow[], at: number): number | null {
  return rows.length === 0 ? null : Math.min(...rows.map((r) => Math.abs(r.at - at)));
}

/** Khoảng rAF ≥ 40 ms của A và B kết thúc cách nhau ≤ 25 ms (tối đa 40 cặp). */
export function sharedStalls(
  a: readonly RafStall[],
  b: readonly RafStall[],
  ctx: { a: readonly CdpRow[]; b: readonly CdpRow[]; lag: readonly ProcessLagSecond[] },
): SharedStall[] {
  const out: SharedStall[] = [];
  for (const x of a) {
    const y = b.find((s) => Math.abs(s.endEpochMs - x.endEpochMs) <= SHARED_STALL_MS);
    if (y === undefined || out.length >= LIST_MAX) continue;
    const sec = Math.floor(x.endEpochMs / 1_000);
    out.push({
      a: x,
      b: y,
      cdpNearestMs: { a: nearest(ctx.a, x.endEpochMs), b: nearest(ctx.b, y.endEpochMs) },
      processLagMs: ctx.lag.find((l) => l.sec === sec)?.lagMaxMs ?? null,
    });
  }
  return out;
}

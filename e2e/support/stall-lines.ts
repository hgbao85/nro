// Dòng tóm tắt "trang khựng" của NT1-23 cho bảng số đo (QA-P1-18, CHỈ ĐỂ BÁO CÁO): một dòng tổng, một dòng mỗi vi phạm
// (giá trị, giờ UTC, chi tiết ngắn) và một dòng mỗi cụm vi phạm (cả hai trang trong ±1,5 s: tác vụ dài, LoAF, nhịp rAF,
// trễ hẹn giờ của luồng chính, message mỗi giây, khoảng trống frame, heap giảm, trễ của tiến trình test). Khối dữ liệu
// đầy đủ và các dòng này vào perf-summary.json (`data`, khoá `summaryLines`, support/perf-reporter.ts in ra).
import type { TestInfo } from '@playwright/test';
import type {
  DwDebugDelayViolation,
  DwDebugFpsViolation,
  DwDebugMotionViolation,
  DwDebugViolationLog,
} from '../../apps/client/src/game/debug/debug-types';
import { recordPerfData } from './sla';
import type { Cluster, PageContext, PageLabel, StallReport, ViolationPoint } from './stall-report';
import type { SharedStall, WindowStats } from './stall-window';

const MAX_VIOLATION_LINES = 30;
export const STALL_DATA_NAME = 'NT1-23 vi phạm và trang khựng (chỉ báo cáo)';

const utc = (ms: number): string => new Date(ms).toISOString().slice(11, 23);
const f1 = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : v.toFixed(1));

function violationLine(v: ViolationPoint): string {
  const head = `${v.page} (${v.kind})`;
  if (v.kind === 'a') {
    const d = v.detail as DwDebugDelayViolation;
    return (
      `${head} trễ ${f1(d.delayMs)} ms lúc ${utc(d.epochMs)}; tick ${d.tick}, vẽ ${d.renderTick.toFixed(2)}, ` +
      `đích ${d.targetTick.toFixed(2)}; cách snapshot trước ${f1(d.gapMs)} ms, cách frame ${f1(d.sinceFrameMs)} ms`
    );
  }
  if (v.kind === 'c') {
    const d = v.detail as DwDebugFpsViolation;
    return (
      `${head} ${f1(d.fps)} fps ${utc(d.startEpochMs)}→${utc(d.endEpochMs)} (${d.frames} frame); trống dài nhất ` +
      `${f1(d.longestGapMs)} ms tới ${utc(d.endEpochMs - (d.endAt - d.longestGapEndAt))}; trung vị frame 2 s trước ` +
      `${f1(d.before.medianMs)} ms, sau ${d.after === null ? 'chưa đủ 2 s' : `${f1(d.after.medianMs)} ms`}`
    );
  }
  const d = v.detail as DwDebugMotionViolation;
  const what = v.kind === 'b' ? 'bước' : 'lệch';
  const subject = d.subject === 'self' ? 'mình' : `eid ${d.subject}`;
  return `${head} ${what} ${f1(d.px)} px (${subject}) lúc ${utc(d.epochMs)}; cách frame trước ${f1(d.frameGapMs)} ms`;
}

/** Reconcile của mình đặt thẳng (cổng `self.snaps` = 0): sai lệch, giờ UTC, trong 2 s khởi động hay không. */
function snapText(v: DwDebugViolationLog): string {
  if (v.snap.length === 0) return '';
  const items = v.snap.map((e) => `${f1(e.errPx)} px lúc ${utc(e.epochMs)}${e.measuring ? '' : ' (khởi động)'}`);
  return `, reconcile đặt thẳng ${items.join(', ')}`;
}

function minOf(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.min(...values);
}

function maxOf(values: readonly number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

/** Giây trọn vẹn nằm trong cụm (bỏ hai giây ở mép, có thể chỉ có một phần quãng). */
function innerSeconds(c: PageContext): PageContext['seconds'] {
  return c.seconds.length > 2 ? c.seconds.slice(1, -1) : c.seconds;
}

function clusterLine(c: Cluster): string {
  const both = (fn: (p: PageContext) => string): string => `A ${fn(c.pages.A)}/B ${fn(c.pages.B)}`;
  const n = (v: number | null): string => (v === null ? '—' : String(Math.round(v)));
  const heapDrop = (p: PageContext): string => {
    let drop = 0;
    for (let i = 1; i < p.cdp.length; i++)
      drop = Math.max(drop, (p.cdp[i - 1]?.heapUsedMb ?? 0) - (p.cdp[i]?.heapUsedMb ?? 0));
    return p.cdp.length < 2 ? '—' : f1(drop);
  };
  return (
    `  cụm ${utc(c.from)}→${utc(c.to)} ±1,5 s: long task ${both((p) => String(p.longtasks.length))}, ` +
    `LoAF ${both((p) => String(p.loafs.length))} (dài nhất ${both((p) => n(maxOf(p.loafs.map((l) => l.dur))))} ms), ` +
    `rAF/s ít nhất ${both((p) => n(minOf(innerSeconds(p).map((s) => s.raf))))}, ` +
    `hẹn giờ trễ max ${both((p) => n(maxOf(p.seconds.map((s) => s.lagMax))))} ms, ` +
    `message/s ít nhất ${both((p) => n(minOf(innerSeconds(p).map((s) => s.msgs))))}, ` +
    `trống frame max ${both((p) => n(p.frames?.maxGapMs ?? null))} ms, ` +
    `luồng chính bận/s max ${both((p) => n(maxOf(p.cdp.map((r) => r.taskMs ?? 0))))} ms, heap giảm ${both(heapDrop)} MB, ` +
    `tiến trình test trễ max ${n(maxOf(c.processLag.map((s) => s.lagMaxMs)))} ms`
  );
}

function pageLine(r: StallReport, l: PageLabel): string {
  const t = r.pages[l];
  const lt = t.longtask as { count: number; maxMs: number } | null;
  const lf = t.loaf as { count: number; maxMs: number; blockingMs: number } | null;
  const lag = t.mainThreadLagMax as { lagMax: number; epochMs: number } | null;
  const w = t.inWindow as WindowStats | null;
  const v = r.violations[l];
  const n = (x: number | null): string => (x === null ? '—' : String(Math.round(x)));
  const inWindow =
    w === null
      ? ''
      : `; trong cửa sổ: long task ${w.longtasks.count} (dài nhất ${n(w.longtasks.maxMs)} ms), LoAF ${w.loafs.count} ` +
        `(dài nhất ${n(w.loafs.maxMs)} ms), hẹn giờ trễ max ${n(w.lagMaxMs)} ms, rAF/s ít nhất ${n(w.rafPerSecMin)} ` +
        `(trung vị ${n(w.rafPerSecMedian)}), khoảng rAF max ${n(w.rafGapMaxMs)} ms (theo mốc rAF ` +
        `${n(w.rafStampGapMaxMs)} ms, hai đồng hồ lệch > 1 vblank ${w.rafClockSplits} lần), message/s ít nhất ` +
        `${n(w.msgsPerSecMin)}, giây im lặng ${w.silentSeconds}, heap giảm > 1 MB ${w.cdp?.heapDrops ?? '—'} lần, ` +
        `khứ hồi CDP max ${n(w.cdp?.rttMaxMs ?? null)} ms`;
  return (
    `  ${l}: vi phạm (a) ${v.delay.length} (b) ${v.step.length} (c) ${v.fps.length} (d) ${v.drift.length}` +
    `${snapText(v)}; cả lượt: ` +
    `long task ${lt === null ? '—' : `${lt.count} (dài nhất ${f1(lt.maxMs)} ms)`}, ` +
    `LoAF ${lf === null ? '—' : `${lf.count} (dài nhất ${f1(lf.maxMs)} ms, chặn ${Math.round(lf.blockingMs)} ms)`}, ` +
    `hẹn giờ trễ max ${lag === null ? '—' : `${f1(lag.lagMax)} ms lúc ${utc(lag.epochMs)}`}${inWindow}`
  );
}

function worstText(x: SharedStall): string {
  return (
    ` (lớn nhất A ${f1(x.a.gapMs)}/B ${f1(x.b.gapMs)} ms lúc ${utc(x.a.endEpochMs)}, mẫu CDP gần nhất ` +
    `A ${f1(x.cdpNearestMs.a)}/B ${f1(x.cdpNearestMs.b)} ms, tiến trình test trễ ${f1(x.processLagMs)} ms)`
  );
}

function headLine(r: StallReport): string {
  const pl = r.processLagMax;
  const pw = r.processLagInWindow;
  const w = r.window;
  const shared = r.sharedRafStalls;
  const worst = shared.reduce<SharedStall | null>(
    (best, x) => (best === null || x.a.gapMs + x.b.gapMs > best.a.gapMs + best.b.gapMs ? x : best),
    null,
  );
  return (
    `Trang khựng (chỉ báo cáo, giờ UTC): cửa sổ đo ${w === null ? '—' : `${utc(w.fromEpochMs)}→${utc(w.toEpochMs)}`}; ` +
    `khoảng rAF ≥ 40 ms cùng lúc ở hai trang: ${shared.length} lần` +
    `${worst === null ? '' : worstText(worst)}; ` +
    `tiến trình test trễ max trong cửa sổ ${pw === null ? '—' : `${pw.maxMs} ms`}, cả lượt ` +
    `${pl === null ? '—' : `${pl.lagMaxMs} ms lúc ${utc(pl.sec * 1_000)}`}`
  );
}

export function stallSummaryLines(r: StallReport): string[] {
  const lines = [headLine(r), pageLine(r, 'A'), pageLine(r, 'B')];
  let printed = 0;
  for (const c of r.clusters) {
    for (const v of c.violations) {
      if (printed >= MAX_VIOLATION_LINES) break;
      lines.push(violationLine(v));
      printed += 1;
    }
    lines.push(clusterLine(c));
  }
  return lines;
}

/**
 * Dựng và ghi khối báo cáo (kèm `summaryLines`) vào perf-summary.json. Chỉ báo cáo: lỗi khi dựng không làm đỏ test, chỉ
 * ghi thông báo lỗi vào khối dữ liệu.
 */
export async function recordStallReport(testInfo: TestInfo, build: () => StallReport): Promise<void> {
  let data: unknown;
  try {
    const report = build();
    data = { ...report, summaryLines: stallSummaryLines(report) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    data = { error: message, summaryLines: [`Trang khựng: không dựng được báo cáo (${message})`] };
  }
  await recordPerfData(testInfo, STALL_DATA_NAME, data);
}

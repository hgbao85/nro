// Phân tích nhịp `world:snapshot` cho integration test NT1-27 (QA TC-P1-MP-18; D-09; PROTOCOL.md mục 6; ARCHITECTURE.md
// mục 8.3). Đếm theo cửa sổ 1 s trên hai đồng hồ:
// - dòng thời gian tick của server: 20 tick liền nhau là 1 s (scheduler bù trôi giữ số tick bám đồng hồ thật);
// - giờ nhận ở client (`LoggedEvent.at`, Date.now()).
// Server và client của test chạy chung một event loop: khi tiến trình bị treo, tick dồn lại (chạy bù tối đa 3 tick một
// lần thức) hoặc bị scheduler bỏ (treo ≥ 150 ms), nên snapshot dồn sang cửa sổ giờ nhận sau. `startStallProbe` ghi các
// lần treo đó để báo cáo cửa sổ nào bị nhiễu, không phải để nới ngưỡng.
import { TICK_MS, type WorldSnapshot } from '@dw/shared';
import type { GameClient } from './game-client';

/** Số tick trong một giây của server (20 ở TICK_MS = 50). */
export const TICKS_PER_SEC = 1_000 / TICK_MS;

export interface TimedSnapshot {
  /** Giờ client nhận (Date.now()). */
  at: number;
  s: WorldSnapshot;
}

/** Khoảng tick hoặc thời gian, gồm cả hai đầu. */
export interface Span {
  from: number;
  to: number;
}

export interface WindowCount {
  /** Tick đầu (cửa sổ theo tick) hoặc mốc Date.now() đầu (cửa sổ theo giờ nhận). */
  start: number;
  count: number;
  /** Lý do cửa sổ bị nhiễu bởi máy (tick bị bỏ, tiến trình treo); `null` = cửa sổ hợp lệ, phải đạt 19–21. */
  disturbed: string | null;
}

export interface StallProbe {
  /** Dừng đo; trả các khoảng (Date.now()) mà event loop không chạy lâu hơn ngưỡng. */
  stop(): Span[];
}

/** Đo các lần event loop bị treo lâu hơn `thresholdMs` (timer 10 ms; Windows làm tròn lên ≈ 15,6 ms). */
export function startStallProbe(thresholdMs: number = TICK_MS): StallProbe {
  const stalls: Span[] = [];
  let last = Date.now();
  const timer = setInterval(() => {
    const now = Date.now();
    if (now - last > thresholdMs) stalls.push({ from: last, to: now });
    last = now;
  }, 10);
  return {
    stop: () => {
      clearInterval(timer);
      return stalls;
    },
  };
}

/** Snapshot nhận từ chỉ số `fromIndex` của nhật ký tới mốc `untilAt` (gồm cả mốc). */
export function timedSnapshots(c: GameClient, fromIndex: number, untilAt: number): TimedSnapshot[] {
  return c.log
    .slice(fromIndex)
    .filter((e) => e.event === 'world:snapshot' && e.at <= untilAt)
    .map((e) => ({ at: e.at, s: e.payload as WorldSnapshot }));
}

const overlaps = (a: Span, b: Span): boolean => a.from <= b.to && b.from <= a.to;
const sumSkipped = (skipped: readonly Span[], window: Span): number =>
  skipped.reduce(
    (n, r) => n + (overlaps(r, window) ? Math.min(r.to, window.to) - Math.max(r.from, window.from) + 1 : 0),
    0,
  );

/** Tick trong [tick đầu, tick cuối] không có snapshot và không nằm trong khoảng scheduler đã bỏ. */
export function missingTicks(snaps: readonly TimedSnapshot[], skipped: readonly Span[]): number[] {
  const seen = new Set(snaps.map((x) => x.s[0]));
  const first = snaps[0]?.s[0] ?? 0;
  const last = snaps.at(-1)?.s[0] ?? -1;
  const missing: number[] = [];
  for (let tick = first; tick <= last; tick += 1) {
    if (!seen.has(tick) && !skipped.some((r) => tick >= r.from && tick <= r.to)) missing.push(tick);
  }
  return missing;
}

/** Cửa sổ 1 s theo tick server [đầu + 20k, đầu + 20(k+1)); chỉ cửa sổ nằm trọn trong lượt ghi. */
export function tickWindows(snaps: readonly TimedSnapshot[], skipped: readonly Span[]): WindowCount[] {
  const first = snaps[0]?.s[0] ?? 0;
  const last = snaps.at(-1)?.s[0] ?? -1;
  const out: WindowCount[] = [];
  for (let start = first; start + TICKS_PER_SEC - 1 <= last; start += TICKS_PER_SEC) {
    const window: Span = { from: start, to: start + TICKS_PER_SEC - 1 };
    const count = snaps.filter((x) => x.s[0] >= window.from && x.s[0] <= window.to).length;
    const lost = sumSkipped(skipped, window);
    out.push({ start, count, disturbed: lost > 0 ? `scheduler bỏ ${lost} tick` : null });
  }
  return out;
}

/** Cửa sổ 1 s theo giờ nhận [t0 + 1000k, t0 + 1000(k+1)), t0 = giờ nhận snapshot đầu; chỉ cửa sổ trọn trong lượt ghi. */
export function wallWindows(snaps: readonly TimedSnapshot[], stalls: readonly Span[], endAt: number): WindowCount[] {
  const t0 = snaps[0]?.at ?? 0;
  const out: WindowCount[] = [];
  for (let start = t0; start + 1_000 <= endAt; start += 1_000) {
    const count = snaps.filter((x) => x.at >= start && x.at < start + 1_000).length;
    // Snapshot của tick bị dồn tới ngay sau lúc treo: tính rộng thêm một tick mỗi bên.
    const near: Span = { from: start - TICK_MS, to: start + 1_000 + TICK_MS };
    const hit = stalls.filter((s) => overlaps(s, near));
    const longest = Math.max(0, ...hit.map((s) => s.to - s.from));
    out.push({ start, count, disturbed: hit.length > 0 ? `tiến trình treo ${longest} ms` : null });
  }
  return out;
}

/** Số tick server tăng mỗi giây theo giờ nhận, trên cả lượt ghi (scheduler bù trôi: phải ≈ 20). */
export function tickRateOverRun(snaps: readonly TimedSnapshot[]): number {
  const a = snaps[0];
  const b = snaps.at(-1);
  if (a === undefined || b === undefined || b.at <= a.at) return 0;
  return ((b.s[0] - a.s[0]) * 1_000) / (b.at - a.at);
}

/** Tick của các snapshot có tuple của `eid`. */
export function tupleTicks(snaps: readonly TimedSnapshot[], eid: number): number[] {
  return snaps.filter((x) => x.s[3].some((t) => t[0] === eid)).map((x) => x.s[0]);
}

/** Số tick scheduler đã bỏ nằm giữa hai tick `a` < `b` (không gồm hai đầu). */
export function skippedBetween(skipped: readonly Span[], a: number, b: number): number {
  return b - a < 2 ? 0 : sumSkipped(skipped, { from: a + 1, to: b - 1 });
}

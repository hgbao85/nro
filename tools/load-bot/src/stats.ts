// Thống kê dùng chung của báo cáo tải: phân vị nearest-rank (cùng quy tắc `percentileOf` của server), tóm tắt phân
// bố, luật p99 chính xác từ số tick chậm, chênh lệch tương đối, KB = 1024 byte (PROTOCOL.md mục 6.7).
import { diffDevMetricsTotals, type DevMetricsTotals, type DevMetricsWindow } from '@dw/shared';

export const KB = 1024;

/** Phân vị `p` (0–100) nearest-rank: phần tử hạng ceil(p/100 × n) của dãy tăng dần; dãy rỗng → null. */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))] ?? null;
}

export interface Summary {
  count: number;
  min: number | null;
  p05: number | null;
  p50: number | null;
  p95: number | null;
  max: number | null;
  mean: number | null;
}

export const round1 = (v: number): number => Math.round(v * 10) / 10;
export const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export function summarize(values: readonly number[]): Summary {
  if (values.length === 0) return { count: 0, min: null, p05: null, p50: null, p95: null, max: null, mean: null };
  let sum = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const v of values) {
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return {
    count: values.length,
    min,
    p05: percentile(values, 5),
    p50: percentile(values, 50),
    p95: percentile(values, 95),
    max,
    mean: round1(sum / values.length),
  };
}

/**
 * p99 nearest-rank của `ran` tick ≤ ngưỡng ⇔ số tick vượt ngưỡng ≤ ran − ceil(0,99 × ran) = floor(ran / 100). Server
 * đếm tick chậm là tick > 25 ms (TICK_SLOW_MS), nên luật này chính xác cho ngưỡng p99 ≤ 25 ms trên mọi số tick.
 */
export function p99WithinLimit(ran: number, slow: number): boolean {
  return slow <= Math.floor(ran / 100);
}

/** |a − b| / max(|a|, |b|); hai số đều 0 → 0. */
export function relDiff(a: number, b: number): number {
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return scale === 0 ? 0 : Math.abs(a - b) / scale;
}

/** Tổng cộng dồn dùng để cắt cửa sổ: đồng hồ đơn điệu của server ở `totals.monoMs`. */
export interface TotalsSample {
  totals: DevMetricsTotals;
}

/**
 * Cắt chuỗi mẫu (theo thứ tự thời gian) thành các cửa sổ liên tiếp không chồng nhau, mỗi cửa sổ dài ít nhất
 * `windowMs` theo đồng hồ server; phần cuối ngắn hơn `windowMs` bị bỏ. Mỗi cửa sổ = hiệu hai mẫu biên.
 */
export function consecutiveWindows(samples: readonly TotalsSample[], windowMs: number): DevMetricsWindow[] {
  const windows: DevMetricsWindow[] = [];
  let from = samples[0];
  if (from === undefined) return windows;
  for (const sample of samples) {
    if (sample.totals.monoMs - from.totals.monoMs >= windowMs) {
      windows.push(diffDevMetricsTotals(from.totals, sample.totals));
      from = sample;
    }
  }
  return windows;
}

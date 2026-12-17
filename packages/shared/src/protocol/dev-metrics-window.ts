// Số đo trên một cửa sổ = hiệu của hai bản chụp `DevMetricsTotals` (P1-35, ARCHITECTURE.md mục 16.2). Một công thức
// duy nhất cho dòng log `metrics` (cửa sổ A-207), cửa sổ trượt của `GET /api/dev/metrics` và `tools/load-bot` (trừ hai
// mẫu bất kỳ của endpoint):
// - tickHz = số tick đã chạy ÷ số giây của cửa sổ (không tính tick bị bỏ, A-207), làm tròn 0.1;
// - perClientPerSec = byte ÷ (tổng thời gian kết nối của các client trong cửa sổ, giây), tức byte mỗi client-giây,
//   làm tròn 0.1; không có client nào thì 0;
// - inputQueueDepthP95 = phân vị 95 kiểu nearest-rank trên phân bố độ sâu hàng đợi input.
import type { DevMetricsTotals, DevTickCounts } from './rest-payloads';

export interface DevMetricsWindow {
  windowMs: number;
  tickHz: number;
  tickCounts: DevTickCounts;
  bytesSent: number;
  bytesRecv: number;
  packetsSent: number;
  packetsRecv: number;
  clientMs: number;
  bytesSentPerClientPerSec: number;
  bytesRecvPerClientPerSec: number;
  inputQueueDepthP95: number;
  inputQueueDropped: number;
  snapshotsSkipped: number;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const nonNegative = (v: number): number => (v > 0 ? v : 0);

/**
 * Phân vị `p` (0–100) kiểu nearest-rank trên phân bố dạng đếm: `counts[i]` = số mẫu có giá trị đúng `i`. Trả chỉ số
 * (giá trị) của mẫu ở hạng `ceil(p/100 × N)`; không có mẫu nào → 0.
 */
export function countsPercentile(counts: readonly number[], p: number): number {
  let total = 0;
  for (const c of counts) total += c;
  if (total <= 0) return 0;
  const rank = Math.max(1, Math.ceil((p / 100) * total));
  let seen = 0;
  for (let i = 0; i < counts.length; i += 1) {
    seen += counts[i] ?? 0;
    if (seen >= rank) return i;
  }
  return counts.length - 1;
}

/** Hiệu từng phần tử `to[i] − from[i]` (thiếu phần tử thì coi là 0, không bao giờ âm). */
export function diffCounts(from: readonly number[], to: readonly number[]): number[] {
  const length = Math.max(from.length, to.length);
  return Array.from({ length }, (_, i) => nonNegative((to[i] ?? 0) - (from[i] ?? 0)));
}

/** Số đo của cửa sổ từ bản chụp `from` tới bản chụp sau `to` (cùng một tiến trình server). */
export function diffDevMetricsTotals(from: DevMetricsTotals, to: DevMetricsTotals): DevMetricsWindow {
  const windowMs = nonNegative(to.monoMs - from.monoMs);
  const ran = nonNegative(to.ticksRan - from.ticksRan);
  const bytesSent = nonNegative(to.bytesSent - from.bytesSent);
  const bytesRecv = nonNegative(to.bytesRecv - from.bytesRecv);
  const clientMs = nonNegative(to.clientMs - from.clientMs);
  const perClientPerSec = (bytes: number): number => (clientMs > 0 ? round1((bytes * 1000) / clientMs) : 0);
  return {
    windowMs,
    tickHz: windowMs > 0 ? round1((ran * 1000) / windowMs) : 0,
    tickCounts: {
      ran,
      skipped: nonNegative(to.ticksSkipped - from.ticksSkipped),
      slow: nonNegative(to.ticksSlow - from.ticksSlow),
      overrun: nonNegative(to.ticksOverrun - from.ticksOverrun),
    },
    bytesSent,
    bytesRecv,
    packetsSent: nonNegative(to.packetsSent - from.packetsSent),
    packetsRecv: nonNegative(to.packetsRecv - from.packetsRecv),
    clientMs,
    bytesSentPerClientPerSec: perClientPerSec(bytesSent),
    bytesRecvPerClientPerSec: perClientPerSec(bytesRecv),
    inputQueueDepthP95: countsPercentile(diffCounts(from.inputQueueDepthCounts, to.inputQueueDepthCounts), 95),
    inputQueueDropped: nonNegative(to.inputQueueDropped - from.inputQueueDropped),
    snapshotsSkipped: nonNegative(to.snapshotsSkipped - from.snapshotsSkipped),
  };
}

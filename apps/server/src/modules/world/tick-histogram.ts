// Vòng đệm thời lượng tick gần nhất (TICK_HISTOGRAM_SIZE) để tính p50/p95/p99 cho log `metrics` (ARCHITECTURE.md
// mục 16.2). Ghi O(1), không cấp phát trong tick; chỉ sắp xếp khi đọc phân vị (ngoài tick, mỗi chu kỳ log).
import { round2 } from '@dw/shared';
import { TICK_HISTOGRAM_SIZE } from './world.constants';

export interface Percentiles {
  p50: number;
  p95: number;
  p99: number;
}

/** Phân vị kiểu nearest-rank trên mảng đã sắp xếp tăng dần; mảng rỗng → 0. */
export function percentileOf(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil((p / 100) * sorted.length);
  const i = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[i] ?? 0;
}

export class TickHistogram {
  private readonly values: Float64Array;
  private count = 0;
  private next = 0;

  constructor(readonly size: number = TICK_HISTOGRAM_SIZE) {
    this.values = new Float64Array(size);
  }

  get length(): number {
    return this.count;
  }

  record(durMs: number): void {
    this.values[this.next] = durMs;
    this.next = (this.next + 1) % this.size;
    if (this.count < this.size) this.count += 1;
  }

  percentiles(): Percentiles {
    const sorted = Array.from(this.values.subarray(0, this.count)).sort((a, b) => a - b);
    return {
      p50: round2(percentileOf(sorted, 50)),
      p95: round2(percentileOf(sorted, 95)),
      p99: round2(percentileOf(sorted, 99)),
    };
  }
}

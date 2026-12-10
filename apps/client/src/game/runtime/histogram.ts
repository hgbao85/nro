// Biểu đồ tần suất cố định cho số đo D-01 của `__DW_DEBUG__.smoothness` (C4.3, chỉ ở dev): không cấp phát mỗi `add`;
// min, max, mean và số mẫu vi phạm chính xác; phân vị đọc từ bin (sai số ≤ một bin). Giá trị ngoài [min, max) được
// đếm vào bin đầu/cuối cho phân vị nhưng min/max vẫn là giá trị thật.
import type { DwDebugDistribution } from '../debug/debug-types';

export class Histogram {
  private readonly bins: Uint32Array;
  private count = 0;
  private sum = 0;
  private lo = Number.POSITIVE_INFINITY;
  private hi = Number.NEGATIVE_INFINITY;
  private overCount = 0;
  private cached: DwDebugDistribution | null = null;

  constructor(
    private readonly min: number,
    private readonly max: number,
    private readonly binWidth: number,
  ) {
    this.bins = new Uint32Array(Math.max(1, Math.ceil((max - min) / binWidth)));
  }

  /** Thêm một mẫu; `over` = mẫu vi phạm ngưỡng của chỉ số (người gọi quyết định, đếm chính xác). */
  add(v: number, over = false): void {
    if (!Number.isFinite(v)) return;
    const last = this.bins.length - 1;
    const i = Math.min(last, Math.max(0, Math.floor((v - this.min) / this.binWidth)));
    this.bins[i] = (this.bins[i] ?? 0) + 1;
    this.count += 1;
    this.sum += v;
    if (v < this.lo) this.lo = v;
    if (v > this.hi) this.hi = v;
    if (over) this.overCount += 1;
    this.cached = null;
  }

  get size(): number {
    return this.count;
  }

  /** Bản tóm tắt; được giữ lại tới lần `add` kế tiếp (đọc mỗi frame không quét lại bin). */
  distribution(): DwDebugDistribution {
    if (this.cached !== null) return this.cached;
    const n = this.count;
    this.cached =
      n === 0
        ? { count: 0, min: null, max: null, mean: null, p05: null, p50: null, p95: null, over: 0 }
        : {
            count: n,
            min: this.lo,
            max: this.hi,
            mean: this.sum / n,
            p05: this.percentile(0.05),
            p50: this.percentile(0.5),
            p95: this.percentile(0.95),
            over: this.overCount,
          };
    return this.cached;
  }

  /** Giữa bin chứa mẫu thứ ceil(q·n), kẹp trong [min, max] thật. */
  private percentile(q: number): number {
    const rank = Math.max(1, Math.ceil(q * this.count));
    let seen = 0;
    for (let i = 0; i < this.bins.length; i++) {
      seen += this.bins[i] ?? 0;
      if (seen >= rank) {
        const mid = this.min + (i + 0.5) * this.binWidth;
        return Math.min(this.hi, Math.max(this.lo, mid));
      }
    }
    return this.hi;
  }
}

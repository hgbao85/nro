// Bộ đếm cộng dồn từ lúc khởi động của MetricsService (P1-35, ARCHITECTURE.md mục 16.2) và vòng đệm bản chụp:
// - MetricsTotals: tick chạy/bỏ/chậm (> 25 ms)/quá hạn (> 50 ms), input bị bỏ vì tràn hàng đợi, phân bố độ sâu hàng đợi
//   input ngay trước mô phỏng. Không bao giờ đặt lại: cửa sổ log `metrics` (A-207) và cửa sổ trượt của
//   `GET /api/dev/metrics` đều là hiệu của hai bản chụp (`diffDevMetricsTotals` của @dw/shared), nên đọc endpoint
//   không làm lệch dòng log và ngược lại;
// - TotalsRing: giữ tối đa `size` bản chụp cách nhau ≥ `everyMs`; bản cũ nhất là mốc đầu cửa sổ của endpoint.
import { type DevMetricsTotals, INPUT_QUEUE_MAX } from '@dw/shared';
import type { TrafficTotals } from './traffic-meter';
import { TICK_OVERRUN_MS, TICK_SLOW_MS } from './world.constants';

/** Số bản chụp của cửa sổ trượt: 11 bản cách nhau ≥ 1 s → cửa sổ ≈ 10 s, bằng histogram 200 tick. */
export const DEV_METRICS_RING_SIZE = 11;
/** Khoảng tối thiểu giữa hai bản chụp của vòng đệm. */
export const DEV_METRICS_SAMPLE_EVERY_MS = 1_000;

export class MetricsTotals {
  ticksRan = 0;
  ticksSkipped = 0;
  ticksSlow = 0;
  ticksOverrun = 0;
  inputQueueDropped = 0;
  private readonly depthCounts: number[] = Array.from({ length: INPUT_QUEUE_MAX + 1 }, () => 0);

  recordTick(durMs: number): void {
    this.ticksRan += 1;
    if (durMs > TICK_SLOW_MS) this.ticksSlow += 1;
    if (durMs > TICK_OVERRUN_MS) this.ticksOverrun += 1;
  }

  recordSkipped(k: number): void {
    this.ticksSkipped += k;
  }

  /** Độ sâu hàng đợi input của một entity ở một tick (kẹp về 0..INPUT_QUEUE_MAX). */
  recordQueueDepth(depth: number): void {
    const i = Math.min(INPUT_QUEUE_MAX, Math.max(0, Math.trunc(depth)));
    this.depthCounts[i] = (this.depthCounts[i] ?? 0) + 1;
  }

  /** Bản chụp độc lập (mảng được sao chép) tại `monoMs`. */
  capture(monoMs: number, traffic: TrafficTotals, snapshotsSkipped: number): DevMetricsTotals {
    return {
      monoMs,
      ticksRan: this.ticksRan,
      ticksSkipped: this.ticksSkipped,
      ticksSlow: this.ticksSlow,
      ticksOverrun: this.ticksOverrun,
      bytesSent: traffic.bytesSent,
      bytesRecv: traffic.bytesRecv,
      packetsSent: traffic.packetsSent,
      packetsRecv: traffic.packetsRecv,
      clientMs: traffic.clientMs,
      snapshotsSkipped,
      inputQueueDropped: this.inputQueueDropped,
      inputQueueDepthCounts: [...this.depthCounts],
    };
  }
}

export class TotalsRing {
  private readonly samples: DevMetricsTotals[] = [];
  private lastAt = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly size: number = DEV_METRICS_RING_SIZE,
    private readonly everyMs: number = DEV_METRICS_SAMPLE_EVERY_MS,
  ) {}

  /** Đã qua `everyMs` từ bản chụp trước (gọi mỗi tick, không cấp phát). */
  due(nowMs: number): boolean {
    return nowMs - this.lastAt >= this.everyMs;
  }

  /** Thêm bản chụp lấy tại `sample.monoMs`; đầy thì bỏ bản cũ nhất. */
  push(sample: DevMetricsTotals): void {
    this.lastAt = sample.monoMs;
    this.samples.push(sample);
    if (this.samples.length > this.size) this.samples.shift();
  }

  /** Bản chụp cũ nhất còn giữ (mốc đầu cửa sổ); chưa có → undefined. */
  oldest(): DevMetricsTotals | undefined {
    return this.samples[0];
  }

  get length(): number {
    return this.samples.length;
  }
}

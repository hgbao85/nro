// Đọc `GET /api/dev/metrics?clients=1` theo chu kỳ `--poll-ms` (P1-35): mỗi mẫu giữ phản hồi đã kiểm bằng zod cùng bộ
// đếm byte của bot đọc ngay lúc nhận phản hồi, để hai bên so được trên cùng một khoảnh khắc. Endpoint nằm dưới lưới
// an toàn `api_ip` 300/phút/IP; 1 lần/s là 60/phút.
import type { ByteCounters, MetricsSample } from './analysis';
import type { RestClient } from './rest-client';

export class MetricsPoller {
  readonly samples: MetricsSample[] = [];
  failures = 0;
  lastError: string | null = null;
  private timer: NodeJS.Timeout | null = null;
  private inFlight = false;

  constructor(
    private readonly rest: RestClient,
    private readonly periodMs: number,
    private readonly readBots: () => ReadonlyMap<number, ByteCounters>,
  ) {}

  /** Một lần đọc ngay; trả mẫu, hoặc null khi lỗi (đã đếm vào `failures`). */
  async sampleNow(): Promise<MetricsSample | null> {
    try {
      const res = await this.rest.devMetrics(true);
      const sample: MetricsSample = { atMs: Date.now(), res, bots: this.readBots() };
      this.samples.push(sample);
      return sample;
    } catch (error) {
      this.failures += 1;
      this.lastError = error instanceof Error ? error.message : String(error);
      return null;
    }
  }

  start(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => {
      if (this.inFlight) return; // lần trước chưa xong: bỏ lượt, không dồn request
      this.inFlight = true;
      void this.sampleNow().finally(() => {
        this.inFlight = false;
      });
    }, this.periodMs);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  /** Các mẫu nhận trong khoảng [fromMs, toMs] (đồng hồ của tiến trình bot). */
  between(fromMs: number, toMs: number): MetricsSample[] {
    return this.samples.filter((s) => s.atMs >= fromMs && s.atMs <= toMs);
  }
}

// Số đo game loop (ARCHITECTURE.md mục 16.2, A-207): histogram thời lượng tick (p50/p95/p99), đếm tick chạy/bỏ/chậm/
// quá hạn theo cửa sổ log, số socket, số khu có người, số entity theo room. Chỉ khi NODE_ENV=development: mỗi
// METRICS_LOG_INTERVAL_MS ghi một dòng `metrics` (demo đọc `tickHz`). P1-35 thêm byte gửi/nhận và GET /api/dev/metrics.
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { GAME_CLOCK, type GameClock } from './clock';
import { MapInstanceManager } from './map-instance-manager';
import { type Percentiles, TickHistogram } from './tick-histogram';
import { WorldTransport } from './world-transport';
import { TICK_OVERRUN_MS, TICK_SLOW_MS } from './world.constants';

export interface TickCounts {
  ran: number;
  skipped: number;
  slow: number;
  overrun: number;
}

export interface TickMetrics {
  /** Tick chạy thật trong cửa sổ hiện tại ÷ số giây của cửa sổ (không tính tick bị bỏ), làm tròn 0.1. */
  tickHz: number;
  tickMs: Percentiles;
  /** Đếm trong cửa sổ hiện tại (từ dòng log trước). */
  ticks: TickCounts;
  sockets: number;
  /** Số khu có ít nhất một entity. */
  rooms: number;
  /** Số entity theo room `map:{mapId}:{instanceNo}` (chỉ khu có người). */
  entitiesByRoom: Record<string, number>;
}

const zeroCounts = (): TickCounts => ({ ran: 0, skipped: 0, slow: 0, overrun: 0 });

@Injectable()
export class MetricsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('MetricsService');
  private readonly histogram = new TickHistogram();
  private window: TickCounts = zeroCounts();
  private windowStartAt: number;
  private lastEntities = 0;
  private queueDrops = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectConfig() private readonly config: AppConfig,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    private readonly transport: WorldTransport,
    private readonly instances: MapInstanceManager,
  ) {
    this.windowStartAt = clock.now();
  }

  onApplicationBootstrap(): void {
    this.rollWindow(this.clock.now());
    if (!this.config.isDevelopment) return;
    this.timer = setInterval(() => this.logMetrics(), this.config.METRICS_LOG_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  /** Gọi ở cuối mỗi tick (bước 7). */
  recordTick(durMs: number, entities: number): void {
    this.histogram.record(durMs);
    this.lastEntities = entities;
    this.window.ran += 1;
    if (durMs > TICK_SLOW_MS) this.window.slow += 1;
    if (durMs > TICK_OVERRUN_MS) this.window.overrun += 1;
  }

  recordSkipped(k: number): void {
    this.window.skipped += k;
  }

  /** Hàng đợi input tràn (bỏ input cũ nhất, D-35); P1-35 đưa ra endpoint metrics. */
  countInputQueueDrop(): void {
    this.queueDrops += 1;
  }

  get inputQueueDrops(): number {
    return this.queueDrops;
  }

  /** Số entity ở tick gần nhất. */
  get entities(): number {
    return this.lastEntities;
  }

  snapshot(nowMs: number = this.clock.now()): TickMetrics {
    const seconds = (nowMs - this.windowStartAt) / 1000;
    const tickHz = seconds > 0 ? Math.round((this.window.ran / seconds) * 10) / 10 : 0;
    let rooms = 0;
    const entitiesByRoom: Record<string, number> = {};
    for (const inst of this.instances.ordered()) {
      if (inst.occupancy === 0) continue;
      rooms += 1;
      entitiesByRoom[inst.room] = inst.occupancy;
    }
    return {
      tickHz,
      tickMs: this.histogram.percentiles(),
      ticks: { ...this.window },
      sockets: this.transport.socketCount(),
      rooms,
      entitiesByRoom,
    };
  }

  /** Bắt đầu cửa sổ đếm mới (sau mỗi dòng log). */
  rollWindow(nowMs: number): void {
    this.window = zeroCounts();
    this.windowStartAt = nowMs;
  }

  private logMetrics(): void {
    const now = this.clock.now();
    this.logger.log({ msg: 'metrics', ...this.snapshot(now) });
    this.rollWindow(now);
  }
}

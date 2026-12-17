// Số đo game loop (ARCHITECTURE.md mục 16.2, A-207, P1-35): histogram thời lượng tick (p50/p95/p99), bộ đếm cộng dồn
// (MetricsTotals), số socket, số khu có người, số entity theo room, snapshot bị bỏ vì áp lực ngược (OutboundPhase).
// Chỉ khi NODE_ENV=development (`metering`):
// - đo byte/packet WebSocket từng socket (TrafficMeter, gắn ở `connection`) và độ sâu hàng đợi input trước mô phỏng;
// - mỗi METRICS_LOG_INTERVAL_MS ghi một dòng `metrics` trên cửa sổ từ dòng trước (demo đọc `tickHz`);
// - giữ vòng đệm bản chụp mỗi giây cho cửa sổ trượt ≈ 10 s của `GET /api/dev/metrics` (`devSnapshot`, không đổi trạng
//   thái nên không làm lệch cửa sổ log).
import { type DevMetricsResponse, type DevMetricsTotals, diffDevMetricsTotals } from '@dw/shared';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { GAME_CLOCK, type GameClock } from './clock';
import type { GameSocket } from './game-socket.types';
import { MapInstanceManager } from './map-instance-manager';
import { MetricsTotals, TotalsRing } from './metrics-totals';
import { OutboundPhase } from './outbound.phase';
import type { PlayerEntity } from './player-entity';
import { type Percentiles, TickHistogram } from './tick-histogram';
import { TrafficMeter } from './traffic-meter';
import { WorldTransport } from './world-transport';

export interface TickCounts {
  ran: number;
  skipped: number;
  slow: number;
  overrun: number;
}

export interface ByteRate {
  /** Từ lúc khởi động. */
  total: number;
  /** Byte mỗi client-giây trong cửa sổ. */
  perClientPerSec: number;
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
  bytesSent: ByteRate;
  bytesRecv: ByteRate;
  /** Các trường dưới đây cũng tính trong cửa sổ hiện tại. */
  inputQueueDepthP95: number;
  inputQueueDropped: number;
  snapshotsSkipped: number;
}

interface RoomCounts {
  rooms: number;
  entitiesByRoom: Record<string, number>;
}

@Injectable()
export class MetricsService implements OnApplicationBootstrap, OnApplicationShutdown {
  /** Đo byte WebSocket và độ sâu hàng đợi input (chỉ development; production không gắn listener nào). */
  readonly metering: boolean;
  private readonly logger = new Logger('MetricsService');
  private readonly histogram = new TickHistogram();
  private readonly totals = new MetricsTotals();
  private readonly traffic: TrafficMeter;
  private readonly ring = new TotalsRing();
  private windowStart: DevMetricsTotals;
  private lastEntities = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectConfig() private readonly config: AppConfig,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    private readonly transport: WorldTransport,
    private readonly instances: MapInstanceManager,
    private readonly outbound: OutboundPhase,
  ) {
    this.metering = config.isDevelopment;
    this.traffic = new TrafficMeter(clock);
    this.windowStart = this.capture(clock.now());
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
    this.totals.recordTick(durMs);
    if (!this.metering) return;
    const nowMs = this.clock.now();
    if (this.ring.due(nowMs)) this.ring.push(this.capture(nowMs));
  }

  recordSkipped(k: number): void {
    this.totals.recordSkipped(k);
  }

  /** Hàng đợi input tràn (bỏ input cũ nhất, D-35). */
  countInputQueueDrop(): void {
    this.totals.inputQueueDropped += 1;
  }

  get inputQueueDrops(): number {
    return this.totals.inputQueueDropped;
  }

  /** Ngay trước mô phỏng (bước 2): độ sâu hàng đợi input của mỗi entity ACTIVE đã gửi `map:ready` (D-35). */
  sampleInputQueues(entities: Iterable<PlayerEntity>): void {
    if (!this.metering) return;
    for (const e of entities) {
      if (e.lifecycle === 'ACTIVE' && e.readyReceived) this.totals.recordQueueDepth(e.input.queue.length);
    }
  }

  /** Bắt đầu đo byte của socket `/game` vừa `connection` (trước `session:welcome`); ngoài development không làm gì. */
  trackSocket(socket: GameSocket): void {
    if (this.metering) this.traffic.track(socket, socket.data.eid);
  }

  /** Số entity ở tick gần nhất. */
  get entities(): number {
    return this.lastEntities;
  }

  /** Số đo trên cửa sổ log hiện tại (A-207); không đổi trạng thái. */
  snapshot(nowMs: number = this.clock.now()): TickMetrics {
    const now = this.capture(nowMs);
    const w = diffDevMetricsTotals(this.windowStart, now);
    return {
      tickHz: w.tickHz,
      tickMs: this.histogram.percentiles(),
      ticks: w.tickCounts,
      sockets: this.transport.socketCount(),
      ...this.roomCounts(),
      bytesSent: { total: now.bytesSent, perClientPerSec: w.bytesSentPerClientPerSec },
      bytesRecv: { total: now.bytesRecv, perClientPerSec: w.bytesRecvPerClientPerSec },
      inputQueueDepthP95: w.inputQueueDepthP95,
      inputQueueDropped: w.inputQueueDropped,
      snapshotsSkipped: w.snapshotsSkipped,
    };
  }

  /**
   * Phản hồi của `GET /api/dev/metrics`: cửa sổ trượt từ bản chụp cũ nhất của vòng đệm (≈ 10 s) tới lúc gọi, cộng
   * `totals` cộng dồn; `withClients` thêm số đo từng socket. Không đổi trạng thái (cửa sổ log giữ nguyên).
   */
  devSnapshot(withClients: boolean): DevMetricsResponse {
    const nowMs = this.clock.now();
    const now = this.capture(nowMs);
    const w = diffDevMetricsTotals(this.ring.oldest() ?? now, now);
    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();
    return {
      sampledAt: new Date().toISOString(),
      windowMs: Math.round(w.windowMs),
      tickHz: w.tickHz,
      tickMs: this.histogram.percentiles(),
      tickCounts: w.tickCounts,
      sockets: this.transport.socketCount(),
      ...this.roomCounts(),
      bytesSent: { total: now.bytesSent, perClientPerSec: w.bytesSentPerClientPerSec },
      bytesRecv: { total: now.bytesRecv, perClientPerSec: w.bytesRecvPerClientPerSec },
      inputQueueDepthP95: w.inputQueueDepthP95,
      inputQueueDropped: w.inputQueueDropped,
      snapshotsSkipped: w.snapshotsSkipped,
      process: { rssBytes: mem.rss, heapUsedBytes: mem.heapUsed, cpuUserUs: cpu.user, cpuSystemUs: cpu.system },
      totals: now,
      ...(withClients ? { clients: this.traffic.clients(nowMs) } : {}),
    };
  }

  /** Bắt đầu cửa sổ log mới (sau mỗi dòng log). */
  rollWindow(nowMs: number): void {
    this.windowStart = this.capture(nowMs);
  }

  private capture(nowMs: number): DevMetricsTotals {
    return this.totals.capture(nowMs, this.traffic.totals(nowMs), this.outbound.snapshotsSkipped);
  }

  private roomCounts(): RoomCounts {
    let rooms = 0;
    const entitiesByRoom: Record<string, number> = {};
    for (const inst of this.instances.ordered()) {
      if (inst.occupancy === 0) continue;
      rooms += 1;
      entitiesByRoom[inst.room] = inst.occupancy;
    }
    return { rooms, entitiesByRoom };
  }

  private logMetrics(): void {
    const now = this.clock.now();
    this.logger.log({ msg: 'metrics', ...this.snapshot(now) });
    this.rollWindow(now);
  }
}

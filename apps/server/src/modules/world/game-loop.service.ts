// Game loop 20 Hz (ARCHITECTURE.md mục 8.1–8.3, D-05). `runTick` chạy đồng bộ các phase theo thứ tự cố định:
//   1 lifecycle → 2 simulation → 3 transfer → 4 outbound → 5 (P1-33 autosave) → 6 housekeeping → 7 metrics.
// Lỗi của một phase được log `tick.error` và không làm dừng loop; việc hoãn (`defer`: kick, gỡ entity) luôn chạy sau
// khi `inTick = false`. `tickFloat` (A-195) = tick + (now − mốc lý thuyết của tick) / TICK_MS, tuyến tính theo đồng hồ.
import { TICK_MS } from '@dw/shared';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { InputProcessor } from '../movement';
import { GAME_CLOCK, type GameClock } from './clock';
import { DriftCorrectedScheduler } from './drift-corrected-scheduler';
import { HousekeepingPhase } from './housekeeping.phase';
import { LifecyclePhase } from './lifecycle.phase';
import { MetricsService } from './metrics.service';
import { OutboundPhase } from './outbound.phase';
import { PlayerDirectory } from './player-directory';
import { SimulationPhase } from './simulation.phase';
import type { TickContext, TickPhase } from './tick-context';
import { TransferPhase } from './transfer.phase';
import { TICK_OVERRUN_MS, TICK_SLOW_LOG_MIN_INTERVAL_MS, TICK_SLOW_MS } from './world.constants';

type NamedPhase = readonly [name: string, phase: TickPhase];

/** Ghi log tối đa 1 dòng mỗi TICK_SLOW_LOG_MIN_INTERVAL_MS, kèm số lần dồn từ dòng trước. */
class ThrottledCounter {
  private count = 0;
  private lastLogAt = Number.NEGATIVE_INFINITY;

  hit(nowMs: number): number | null {
    this.count += 1;
    if (nowMs - this.lastLogAt < TICK_SLOW_LOG_MIN_INTERVAL_MS) return null;
    const count = this.count;
    this.count = 0;
    this.lastLogAt = nowMs;
    return count;
  }
}

@Injectable()
export class GameLoopService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('GameLoopService');
  private readonly phases: readonly NamedPhase[];
  private readonly deferred: Array<() => void> = [];
  private readonly slowLog = new ThrottledCounter();
  private readonly overrunLog = new ThrottledCounter();
  private scheduler: DriftCorrectedScheduler | null = null;
  private tickNo = 0;
  private slotAt: number;
  private inTickFlag = false;

  constructor(
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
    private readonly directory: PlayerDirectory,
    private readonly inputProcessor: InputProcessor,
    private readonly metrics: MetricsService,
    lifecyclePhase: LifecyclePhase,
    simulationPhase: SimulationPhase,
    transferPhase: TransferPhase,
    outboundPhase: OutboundPhase,
    housekeepingPhase: HousekeepingPhase,
  ) {
    this.slotAt = clock.now();
    this.phases = [
      ['lifecycle', lifecyclePhase],
      ['simulation', simulationPhase],
      ['transfer', transferPhase],
      ['outbound', outboundPhase],
      // 5: P1-33 AutosavePhase (tick % SAVE_SLOTS === e.saveOffsetTick && e.dirty)
      ['housekeeping', housekeepingPhase],
    ];
  }

  get tick(): number {
    return this.tickNo;
  }

  get inTick(): boolean {
    return this.inTickFlag;
  }

  /** Tick dạng số thực cho `session:welcome`/`time:pong` (A-195); không bao giờ nhỏ hơn `tick`. */
  tickFloat(nowMs: number = this.clock.now()): number {
    return this.tickNo + Math.max(0, (nowMs - this.slotAt) / TICK_MS);
  }

  /** Trong tick: xếp hàng, chạy sau khi tick xong; ngoài tick: chạy ngay. Lỗi của `fn` chỉ được log. */
  defer(fn: () => void): void {
    if (this.inTickFlag) this.deferred.push(fn);
    else this.runDeferred(fn);
  }

  onApplicationBootstrap(): void {
    this.start();
  }

  onApplicationShutdown(): void {
    this.stop();
  }

  start(): void {
    this.scheduler ??= new DriftCorrectedScheduler(
      (tick, nowMs, slotAtMs) => this.runTick(tick, nowMs, slotAtMs),
      (skipped, tick) => this.onSkip(skipped, tick),
    );
    if (this.scheduler.running) return;
    this.slotAt = this.clock.now();
    this.scheduler.start();
  }

  /** Dừng sau tick đang chạy; gọi nhiều lần không sao. */
  stop(): void {
    this.scheduler?.stop();
  }

  /** Một tick (scheduler gọi; public để test). Không bao giờ ném lỗi ra ngoài (scheduler phải luôn hẹn tick sau). */
  runTick(tick: number, nowMs: number, slotAtMs: number): void {
    this.tickNo = tick;
    this.slotAt = slotAtMs;
    const t0 = this.clock.now();
    this.inTickFlag = true;
    const ctx: TickContext = {
      tick,
      nowMs,
      snapshotDue: tick % this.config.SNAPSHOT_EVERY_N_TICKS === 0,
      transfers: [],
      defer: (fn) => this.defer(fn),
    };
    try {
      for (const [name, phase] of this.phases) this.runPhase(name, phase, ctx);
      this.runPhase('metrics', { run: () => this.recordMetrics(tick, nowMs, this.clock.now() - t0) }, ctx);
    } finally {
      this.inTickFlag = false;
      this.drainDeferred();
    }
  }

  /** Scheduler bỏ `k` tick (AR-33): đếm metric, cộng ngân sách cho entity ACTIVE đã gửi `map:ready` (trần 25). */
  onSkip(skipped: number, tick: number): void {
    this.tickNo = tick;
    this.slotAt += skipped * TICK_MS;
    try {
      this.metrics.recordSkipped(skipped);
      this.logger.warn({ msg: 'tick.skipped', skipped, tick });
      for (const e of this.directory.all()) {
        if (e.lifecycle === 'ACTIVE' && e.readyReceived) this.inputProcessor.onSkip(e.input, skipped);
      }
    } catch (err) {
      this.logger.error({ msg: 'tick.error', tick, phase: 'skip', error: describeError(err) });
    }
  }

  private runPhase(name: string, phase: TickPhase, ctx: TickContext): void {
    try {
      phase.run(ctx);
    } catch (err) {
      this.logger.error({
        msg: 'tick.error',
        tick: ctx.tick,
        phase: name,
        error: describeError(err),
        stack: err instanceof Error ? err.stack : undefined,
      });
    }
  }

  private recordMetrics(tick: number, nowMs: number, durMs: number): void {
    const entities = this.directory.size;
    this.metrics.recordTick(durMs, entities);
    if (durMs > TICK_SLOW_MS) {
      const count = this.slowLog.hit(nowMs);
      if (count !== null) this.logger.warn({ msg: 'tick.slow', tick, durMs: Math.round(durMs), count, entities });
    }
    if (durMs > TICK_OVERRUN_MS) {
      const count = this.overrunLog.hit(nowMs);
      if (count !== null) this.logger.warn({ msg: 'tick.overrun', tick, durMs: Math.round(durMs), count, entities });
    }
  }

  private drainDeferred(): void {
    while (this.deferred.length > 0) {
      const fn = this.deferred.shift();
      if (fn !== undefined) this.runDeferred(fn);
    }
  }

  private runDeferred(fn: () => void): void {
    try {
      fn();
    } catch (err) {
      this.logger.error({ msg: 'tick.error', tick: this.tickNo, phase: 'defer', error: describeError(err) });
    }
  }
}

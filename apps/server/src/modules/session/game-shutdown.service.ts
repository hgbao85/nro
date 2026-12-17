// Tắt server êm (ARCHITECTURE.md mục 8.6; D-02, AR-13, AR-26; A-296, A-297, A-300). `onModuleDestroy` (hook sớm nhất
// của Nest) đóng ShutdownGate ngay; `beforeApplicationShutdown` chạy đúng thứ tự, mỗi bước trong try/catch riêng (lỗi
// → `shutdown.step_failed`, các bước sau vẫn chạy), gọi lần hai thì trả về ngay, không bao giờ throw:
// 0 cổng + `shutdown.begin` → 1a báo tắt server (`system:notice` maintenance + bản chép kênh system) → 1b ngừng nhận TCP
// mới (REST đang chạy vẫn xong) → 2 dừng làm mới presence, dừng game loop (entity đứng yên) → 3 chụp + lưu mọi entity
// (ACTIVE, LINKDEAD, LOADING) ≤ 10 s, bản chưa lưu được log error đủ cột RAM → 4 kick SERVER_SHUTDOWN từng phiên (audit
// `session.kick`) rồi ngắt mọi socket còn lại → 5 xoá presence của tiến trình ≤ 1,5 s → 5b xả audit ≤ 1,5 s (trước khi
// Prisma đóng) → `shutdown.complete { ms, unsaved, exitCode }`. Kết quả bước 3 ghi vào ShutdownOutcome: còn bản chưa
// lưu (hoặc bước lưu hỏng giữa chừng) thì tiến trình thoát mã 1 thay vì 0 (D-52). Sau đó Nest đóng Socket.IO/HTTP rồi
// tới hook `onApplicationShutdown` của hạ tầng.
import { type BeforeApplicationShutdown, Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { describeError } from '../../common/utils/describe-error';
import { withTimeout } from '../../common/utils/with-timeout';
import { AuditService } from '../audit';
import { runtimeSnapshotLogFields } from '../character';
import { ChatService } from '../chat';
import {
  GAME_CLOCK,
  type GameClock,
  GameLoopService,
  PersistenceService,
  WorldService,
  WorldTransport,
} from '../world';
import { PresenceService } from './presence.service';
import { SessionDiscipline } from './session-discipline';
import { SessionRegistry } from './session-registry';
import { SHUTDOWN_FLUSH_TIMEOUT_MS, SHUTDOWN_STEP_TIMEOUT_MS } from './session.constants';
import { ShutdownGate } from './shutdown-gate';
import { ShutdownOutcome, shutdownExitCode } from './shutdown-outcome';
import { SHUTDOWN_NOTICE } from './socket-messages';

interface Closable {
  close(): unknown;
}

const isClosable = (v: unknown): v is Closable =>
  typeof v === 'object' && v !== null && 'close' in v && typeof v.close === 'function';

@Injectable()
export class GameShutdownService implements OnModuleDestroy, BeforeApplicationShutdown {
  private readonly logger = new Logger('GameShutdownService');
  private started = false;

  constructor(
    private readonly gate: ShutdownGate,
    private readonly registry: SessionRegistry,
    private readonly discipline: SessionDiscipline,
    private readonly presence: PresenceService,
    private readonly loop: GameLoopService,
    private readonly persistence: PersistenceService,
    private readonly world: WorldService,
    private readonly transport: WorldTransport,
    private readonly chat: ChatService,
    private readonly audit: AuditService,
    private readonly adapterHost: HttpAdapterHost,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    private readonly outcome: ShutdownOutcome,
  ) {}

  /** Hook sớm nhất của Nest: đóng cổng ngay (handshake mới, gói C→S, handler disconnect đều dừng). */
  onModuleDestroy(): void {
    this.gate.close(this.clock.now());
  }

  /** Không bao giờ throw; gọi lần hai thì trả về ngay. */
  async beforeApplicationShutdown(signal?: string): Promise<void> {
    if (this.started) return;
    this.started = true;
    const t0 = this.clock.now();
    this.step('gate', () => this.begin(t0, signal));
    this.step('notice', () => this.chat.announceToAll(SHUTDOWN_NOTICE));
    this.step('http', () => this.stopAcceptingTcp());
    this.step('freeze', () => this.presence.stopRefresh());
    this.step('freeze', () => this.loop.stop());
    await this.stepAsync('flush', () => this.flush());
    this.step('kick', () => this.kickAll());
    await this.stepAsync('presence', () => withTimeout(this.presence.removeAllOwned(), SHUTDOWN_STEP_TIMEOUT_MS));
    await this.stepAsync('audit', () => this.flushAudit());
    this.logger.log({
      msg: 'shutdown.complete',
      ms: Math.round(this.clock.now() - t0),
      unsaved: this.outcome.unsaved,
      exitCode: shutdownExitCode(0, this.outcome.lostData),
    });
  }

  private begin(t0: number, signal: string | undefined): void {
    this.gate.close(t0);
    let entities = 0;
    this.world.forEachEntity(() => (entities += 1));
    this.logger.log({
      msg: 'shutdown.begin',
      signal: signal ?? 'close',
      sockets: this.transport.socketCount(),
      entities,
    });
  }

  /** 1b: `server.close()` của HTTP server (gọi hai lần vẫn an toàn); kết nối đang mở vẫn chạy tới khi Nest đóng. */
  private stopAcceptingTcp(): void {
    const server: unknown = this.adapterHost.httpAdapter?.getHttpServer();
    if (isClosable(server)) server.close();
  }

  private async flush(): Promise<void> {
    const t = this.clock.now();
    this.outcome.flushStarted();
    this.world.forEachEntity((e) => this.persistence.enqueue(this.world.snapshotFor(e)));
    const pending = this.persistence.pendingCount;
    const unsaved = await this.persistence.flushAll(SHUTDOWN_FLUSH_TIMEOUT_MS);
    this.outcome.flushFinished(unsaved.length);
    for (const s of unsaved) {
      this.logger.error({ msg: 'persistence.unsaved_on_shutdown', ...runtimeSnapshotLogFields(s) });
    }
    this.logger.log({
      msg: 'shutdown.flushed',
      saved: Math.max(0, pending - unsaved.length),
      unsaved: unsaved.length,
      ms: Math.round(this.clock.now() - t),
    });
  }

  private kickAll(): void {
    for (const s of [...this.registry.all()]) {
      try {
        this.discipline.kick(s, 'SERVER_SHUTDOWN');
      } catch (err) {
        this.logger.error({
          msg: 'shutdown.step_failed',
          step: 'kick',
          socketId: s.socket.id,
          error: describeError(err),
        });
      }
    }
    this.transport.nsp?.disconnectSockets(true); // lưới an toàn: socket chưa vào danh bạ
  }

  private async flushAudit(): Promise<void> {
    if (!(await this.audit.flush(SHUTDOWN_STEP_TIMEOUT_MS)))
      throw new Error(`timeout after ${SHUTDOWN_STEP_TIMEOUT_MS} ms`);
  }

  private step(step: string, fn: () => void): void {
    try {
      fn();
    } catch (err) {
      this.logger.error({ msg: 'shutdown.step_failed', step, error: describeError(err) });
    }
  }

  private async stepAsync(step: string, fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error({ msg: 'shutdown.step_failed', step, error: describeError(err) });
    }
  }
}

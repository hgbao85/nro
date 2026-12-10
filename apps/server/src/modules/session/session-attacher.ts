// Bước 10 của handshake (PROTOCOL.md mục 2.2, 8.5; A-196, A-197, A-212): thực thi kế hoạch.
// Phần chuẩn bị bất đồng bộ (dưới khoá tài khoản, mọi lần chờ qua `deadline`): chờ bản lưu đang chờ rồi đọc lại dòng
// nhân vật (fresh/takeover, AR-14), đọc thông báo (kết nối không resume). Sau lần chờ cuối là đoạn ĐỒNG BỘ tới lúc
// trả phiên: kiểm hạn + transport còn mở, sid/tài khoản/nhân vật vừa bị thu hồi/khoá/xoá trong lúc handshake (A-272),
// lập lại kế hoạch từ RAM (khác → rời đoạn đồng bộ khi chưa đổi gì, lập lại đúng một lần), giữ chỗ khu, rồi mới tới các
// thay đổi trạng thái. Đang tắt server → INTERNAL ngay dòng đầu của đoạn đồng bộ (A-296). Resume entity không socket
// (LINKDEAD/LOADING, A-287) không kick ai; gắn xong thì quên sid đã nhớ của entity (A-290). Socket.IO bỏ socket mà
// không phát `connection` nếu transport đóng trong lúc middleware còn chờ, nên có thêm hẹn giờ gỡ phiên mồ côi.
import type { AccessTokenClaims, AccountRole, SystemNoticePayload } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { CharacterRepository, type CharacterPlayRow, toWireAppearance } from '../character';
import { MapService, type ResolvedPosition } from '../map';
import { ServerStatusService } from '../server-status';
import {
  GAME_CLOCK,
  type GameClock,
  type GameSocket,
  type MapInstance,
  PersistenceService,
  type PlayerEntity,
  WorldService,
} from '../world';
import type { HandshakeDeadline } from './handshake-deadline';
import { HandshakeRejection } from './handshake-rejection';
import { HandshakeTombstones } from './handshake-tombstones';
import { checkPlayLoad, resolveRowPosition } from './play-load';
import { PresenceService } from './presence.service';
import { SessionDiscipline } from './session-discipline';
import { SessionLifecycle } from './session-lifecycle.service';
import { SessionPlanStep } from './session-plan-step';
import { evictedBy, planSession, samePlan, type SessionPlan } from './session-planner';
import { SessionRegistry } from './session-registry';
import { ShutdownGate } from './shutdown-gate';
import { ORPHAN_ATTACH_TIMEOUT_MS, PENDING_SAVE_WAIT_MS, VIOLATION_MERGE_MS } from './session.constants';
import { SocketSession } from './socket-session';
import { toWelcomeNotices } from './welcome-notices';

export interface AttachContext {
  socket: GameSocket;
  ip: string;
  claims: AccessTokenClaims;
  role: AccountRole;
  row: CharacterPlayRow;
  position: ResolvedPosition;
  plan: SessionPlan;
}

type AttachTarget = { entity: PlayerEntity } | { instance: MapInstance };

interface Prepared {
  row: CharacterPlayRow;
  position: ResolvedPosition;
  notices: SystemNoticePayload[];
}

@Injectable()
export class SessionAttacher {
  private readonly logger = new Logger('SessionAttacher');

  constructor(
    private readonly planStep: SessionPlanStep,
    private readonly persistence: PersistenceService,
    private readonly characters: CharacterRepository,
    private readonly maps: MapService,
    private readonly serverStatus: ServerStatusService,
    private readonly tombstones: HandshakeTombstones,
    private readonly registry: SessionRegistry,
    private readonly world: WorldService,
    private readonly presence: PresenceService,
    private readonly lifecycle: SessionLifecycle,
    private readonly discipline: SessionDiscipline,
    private readonly gate: ShutdownGate,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  async attach(ctx: AttachContext, deadline: HandshakeDeadline): Promise<SocketSession> {
    let plan = ctx.plan;
    let current: Pick<Prepared, 'row' | 'position'> = { row: ctx.row, position: ctx.position };
    for (let round = 0; ; round += 1) {
      const prepared = await this.prepare(ctx, plan, current, deadline);
      current = prepared;
      const session = this.attachSync(ctx, plan, prepared, deadline);
      if (session !== null) return session;
      if (round >= 1) throw new HandshakeRejection('INTERNAL'); // kế hoạch đổi lần thứ hai
      plan = await this.planStep.plan({ accountId: ctx.claims.sub, characterId: ctx.row.id }, deadline);
      this.planStep.assertCapacity(plan, current.position.map.mapId);
    }
  }

  /** Phần chuẩn bị bất đồng bộ (S6.1 bước 1–2). */
  private async prepare(
    ctx: AttachContext,
    plan: SessionPlan,
    current: Pick<Prepared, 'row' | 'position'>,
    deadline: HandshakeDeadline,
  ): Promise<Prepared> {
    let { row, position } = current;
    if (plan.kind !== 'resume' && this.persistence.hasPending(row.id)) {
      const waitMs = Math.min(PENDING_SAVE_WAIT_MS, deadline.remainingMs());
      const idle = await deadline.run(this.persistence.whenIdle(row.id, waitMs), 'pending_save');
      if (!idle) throw new HandshakeRejection('INTERNAL'); // AR-14
      const load = await deadline.run(this.characters.loadForPlay(ctx.claims.sub, row.id), 'reload');
      row = checkPlayLoad(load, this.serverStatus.isMaintenanceMode()).row;
      position = resolveRowPosition(this.maps, row, this.logger);
      this.planStep.assertCapacity(plan, position.map.mapId);
    }
    const notices = plan.kind === 'resume' ? [] : await this.loadNotices(deadline);
    return { row, position, notices };
  }

  private async loadNotices(deadline: HandshakeDeadline): Promise<SystemNoticePayload[]> {
    try {
      return toWelcomeNotices((await deadline.run(this.serverStatus.getPublicStatus(), 'notices')).announcements);
    } catch (err) {
      this.logger.warn({ msg: 'session.notices_failed', error: describeError(err) }); // A-203: không từ chối kết nối
      return [];
    }
  }

  /** Đoạn đồng bộ (S6.1 bước 4–8). Kế hoạch đã đổi → null, chưa đổi gì. Không có `await` trong hàm này. */
  private attachSync(
    ctx: AttachContext,
    plan: SessionPlan,
    prepared: Prepared,
    deadline: HandshakeDeadline,
  ): SocketSession | null {
    if (this.gate.closing) throw new HandshakeRejection('INTERNAL'); // đang tắt server (A-296), trước mọi thay đổi
    const { socket, claims } = ctx;
    const accountId = claims.sub;
    const { row, position, notices } = prepared;
    if (deadline.expired() || socket.conn.readyState !== 'open') throw new HandshakeRejection('INTERNAL');
    const revoked = this.tombstones.rejection({ sid: claims.sid, accountId, characterId: row.id });
    if (revoked !== null) throw new HandshakeRejection(revoked);
    const fresh = planSession({
      accountId,
      characterId: row.id,
      current: this.registry.currentForAccount(accountId),
      entities: this.world.findByAccount(accountId),
    });
    if (!samePlan(plan, fresh)) return null;
    const target: AttachTarget =
      plan.kind === 'resume' ? { entity: plan.entity } : { instance: this.reserve(position, plan.evictEntities) };

    // ---- Thay đổi trạng thái, đúng thứ tự ----
    if (plan.previous !== undefined) {
      plan.previous.superseded = true;
      this.lifecycle.kick(plan.previous, 'LOGGED_IN_ELSEWHERE');
    }
    const evicted = evictedBy(plan);
    for (const e of evicted) this.world.leave(e, 'takeover');
    const entity =
      'entity' in target
        ? target.entity
        : this.world.enterFresh({
            row,
            position,
            instance: target.instance,
            appearance: toWireAppearance(row.appearance, row.id),
          });
    const nowMs = this.clock.now();
    const connectedAt = Date.now();
    const session = new SocketSession({
      socket,
      accountId,
      sid: claims.sid,
      role: ctx.role,
      characterId: row.id,
      ip: ctx.ip,
      connectedAt,
      resumed: plan.kind === 'resume',
      entity,
      control: this.discipline,
      nowMs,
      violations: {
        kickCount: this.config.VIOLATION_KICK_COUNT,
        windowMs: this.config.VIOLATION_WINDOW_MS,
        mergeMs: VIOLATION_MERGE_MS,
      },
    });
    session.pendingMapEnter = this.world.attachLink(
      entity,
      session,
      plan.kind === 'resume' ? 'resume' : 'login',
      notices,
    );
    socket.data = {
      accountId,
      sid: claims.sid,
      role: ctx.role,
      characterId: row.id,
      eid: entity.eid,
      ip: ctx.ip,
      connectedAt,
    };
    this.registry.add(session);
    this.registry.forgetDetached(row.id);
    this.writePresence(
      session,
      evicted.map((e) => e.characterId),
    );
    if (plan.kind !== 'resume') this.touchLastLogin(row.id);
    setTimeout(() => this.lifecycle.dropIfOrphan(session), ORPHAN_ATTACH_TIMEOUT_MS).unref();
    return session;
  }

  private writePresence(session: SocketSession, evictedCharacterIds: string[]): void {
    const record = {
      socketId: session.socket.id,
      characterId: session.characterId,
      mapId: session.entity.instance.mapId,
      since: session.connectedAt,
    };
    this.presence.write(session.accountId, record, evictedCharacterIds).catch((err: unknown) => {
      this.logger.warn({ msg: 'presence.write_failed', accountId: session.accountId, error: describeError(err) });
    });
  }

  private touchLastLogin(characterId: string): void {
    this.characters.touchLastLogin(characterId).catch((err: unknown) => {
      this.logger.warn({
        msg: 'session.handshake_error',
        stage: 'touch_last_login',
        characterId,
        error: describeError(err),
      });
    });
  }

  /** Giữ chỗ khu trước mọi thay đổi trạng thái; khu vừa đầy → SERVER_FULL. */
  private reserve(position: ResolvedPosition, freeing: readonly PlayerEntity[]): MapInstance {
    const instance = this.world.reserveInstance(position.map.mapId, freeing);
    if (instance === null) throw new HandshakeRejection('SERVER_FULL');
    return instance;
  }
}

// Vòng đời phiên sau handshake (PROTOCOL.md mục 2.7, 2.8, 5.15; ARCHITECTURE.md mục 13; D-26, A-285):
// - onConnected: lắp handler disconnect/error, cài middleware, gửi `session:welcome` rồi `map:enter` đã dựng ở bước 10;
// - onDisconnect: gỡ khỏi danh bạ; đang tắt server, phiên bị thay thế hoặc không còn giữ entity → không làm gì; đã bị
//   kick → lưu + gỡ ngay; `client namespace disconnect` → lưu + gỡ ngay; mọi lý do khác → entity LINKDEAD (không socket)
//   trong RECONNECT_GRACE_MS, nhớ sid để thu hồi phiên gỡ được (A-290);
// - kick/reject: chuyển cho SessionDiscipline; dropIfOrphan: gỡ phiên đã gắn mà không bao giờ có `connection` (A-196).
// Presence được xoá theo `world.onLeave` (PresenceService, A-289), không xoá ở đây.
import type { AckCallback, ErrorCode, KickReason } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DisconnectReason } from 'socket.io';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { GAME_CLOCK, type GameClock, GameLoopService, type GameSocket, WorldService } from '../world';
import { disconnectAction } from './disconnect-policy';
import { InboundPipeline } from './inbound-pipeline';
import { isPayloadTooLarge } from './payload-too-large';
import { SessionDiscipline } from './session-discipline';
import { SessionRegistry } from './session-registry';
import { buildSessionWelcome } from './session-welcome';
import { ShutdownGate } from './shutdown-gate';
import type { SocketSession } from './socket-session';

const idsOf = (s: SocketSession): { socketId: string; accountId: string; characterId: string } => ({
  socketId: s.socket.id,
  accountId: s.accountId,
  characterId: s.characterId,
});

@Injectable()
export class SessionLifecycle {
  private readonly logger = new Logger('SessionLifecycle');

  constructor(
    private readonly registry: SessionRegistry,
    private readonly discipline: SessionDiscipline,
    private readonly pipeline: InboundPipeline,
    private readonly world: WorldService,
    private readonly loop: GameLoopService,
    private readonly gate: ShutdownGate,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
  ) {
    // Entity bị gỡ khỏi RAM (mọi nguyên nhân) → quên sid của socket cuối (A-290).
    this.world.onLeave((e) => this.registry.forgetDetached(e.characterId));
  }

  onConnected(socket: GameSocket): void {
    const session = this.registry.get(socket.id);
    if (session === undefined || session.superseded) {
      socket.disconnect(true);
      return;
    }
    socket.on('disconnect', (reason, description: unknown) => this.onDisconnect(session, reason, description));
    socket.on('error', (err: Error) => {
      this.logger.warn({ msg: 'session.socket_error', ...idsOf(session), error: describeError(err) });
    });
    this.pipeline.install(session);
    socket.emit('session:welcome', buildSessionWelcome(session, this.loop.tickFloat(), this.config));
    if (session.pendingMapEnter !== null) socket.emit('map:enter', session.pendingMapEnter);
    session.connected = true;
    const e = session.entity;
    this.logger.log({
      msg: 'session.connect',
      ...idsOf(session),
      eid: e.eid,
      resumed: session.resumed,
      mapId: e.instance.mapId,
      instanceId: e.instance.instanceId,
      transport: socket.conn.transport.name,
    });
  }

  onDisconnect(session: SocketSession, reason: DisconnectReason, description: unknown): void {
    this.registry.remove(session);
    if (isPayloadTooLarge(reason, description)) {
      this.logger.warn({ msg: 'protocol_violation', code: 'PAYLOAD_TOO_LARGE', ...idsOf(session) }); // A-213
    }
    this.logger.log({ msg: 'session.disconnect', reason, ...idsOf(session) });
    if (this.gate.closing || session.superseded || !session.isCurrent) return; // tắt server: bước flush lưu mọi entity
    if (session.kickReason !== null) {
      this.world.leave(session.entity, 'kicked');
      return;
    }
    if (disconnectAction(reason) === 'leave') {
      this.world.leave(session.entity, 'client_disconnect');
      return;
    }
    const e = session.entity;
    const graceMs = this.config.RECONNECT_GRACE_MS;
    this.world.detachLink(e, session, this.clock.now() + graceMs);
    this.registry.rememberDetached(session);
    this.logger.log({
      msg: 'session.linkdead',
      reason,
      graceMs,
      ...idsOf(session),
      eid: e.eid,
      lifecycle: e.lifecycle,
      mapId: e.instance.mapId,
      instanceId: e.instance.instanceId,
    });
  }

  kick(session: SocketSession, reason: KickReason): void {
    this.discipline.kick(session, reason);
  }

  reject(session: SocketSession, code: ErrorCode, event: string, ack?: AckCallback, retryAfterMs?: number): void {
    this.discipline.reject(session, code, event, ack, retryAfterMs);
  }

  /**
   * Hẹn giờ của bước 10: phiên chưa có `connection` sau ORPHAN_ATTACH_TIMEOUT_MS → lưu + gỡ entity (presence theo
   * `world.onLeave`), đóng transport. Đang tắt server thì bỏ qua: bước flush lưu entity.
   */
  dropIfOrphan(session: SocketSession): void {
    if (this.gate.closing || session.connected || this.registry.get(session.socket.id) !== session) return;
    this.registry.remove(session);
    if (session.isCurrent) this.world.leave(session.entity, 'client_disconnect');
    if (session.socket.connected) session.socket.disconnect(true);
    else session.socket.conn.close();
    this.logger.warn({ msg: 'session.orphaned', ...idsOf(session) });
  }
}

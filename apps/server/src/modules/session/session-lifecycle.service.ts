// Vòng đời phiên sau handshake (PROTOCOL.md mục 2.7, 2.8, 5.15; ARCHITECTURE.md mục 13):
// - onConnected: lắp handler disconnect/error, cài middleware, gửi `session:welcome` rồi `map:enter` đã dựng ở bước 10;
// - onDisconnect: gỡ khỏi danh bạ; phiên hiện hành thì lưu + gỡ entity và xoá presence ('leave'; M3 mọi lý do, SD-1),
//   P1-34 thêm nhánh 'linkdead';
// - kick/reject: chuyển cho SessionDiscipline; dropIfOrphan: gỡ phiên đã gắn mà không bao giờ có `connection` (A-196).
import type { AckCallback, ErrorCode, KickReason } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DisconnectReason } from 'socket.io';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { GAME_CLOCK, type GameClock, GameLoopService, type GameSocket, WorldService } from '../world';
import { disconnectAction } from './disconnect-policy';
import { InboundPipeline } from './inbound-pipeline';
import { isPayloadTooLarge } from './payload-too-large';
import { PresenceService } from './presence.service';
import { SessionDiscipline } from './session-discipline';
import { SessionRegistry } from './session-registry';
import { buildSessionWelcome } from './session-welcome';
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
    private readonly presence: PresenceService,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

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
    if (this.registry.shuttingDown || session.superseded || !session.isCurrent) return;
    const kicked = session.kickReason !== null;
    const action = kicked || reason === 'client namespace disconnect' ? 'leave' : disconnectAction(reason);
    if (action === 'leave') {
      this.world.leave(session.entity, kicked ? 'kicked' : 'client_disconnect');
      this.removePresence(session);
    } else {
      this.world.detachLink(session.entity, session, this.clock.now() + this.config.RECONNECT_GRACE_MS);
    }
  }

  kick(session: SocketSession, reason: KickReason): void {
    this.discipline.kick(session, reason);
  }

  reject(session: SocketSession, code: ErrorCode, event: string, ack?: AckCallback, retryAfterMs?: number): void {
    this.discipline.reject(session, code, event, ack, retryAfterMs);
  }

  /** Hẹn giờ của bước 10: phiên chưa có `connection` sau ORPHAN_ATTACH_TIMEOUT_MS → lưu + gỡ entity, đóng transport. */
  dropIfOrphan(session: SocketSession): void {
    if (session.connected || this.registry.get(session.socket.id) !== session) return;
    this.registry.remove(session);
    if (session.isCurrent) {
      this.world.leave(session.entity, 'client_disconnect');
      this.removePresence(session);
    }
    if (session.socket.connected) session.socket.disconnect(true);
    else session.socket.conn.close();
    this.logger.warn({ msg: 'session.orphaned', ...idsOf(session) });
  }

  private removePresence(session: SocketSession): void {
    this.presence.removeIfOwner(session.accountId, session.socket.id, session.characterId).catch((err: unknown) => {
      this.logger.warn({ msg: 'presence.write_failed', op: 'remove', ...idsOf(session), error: describeError(err) });
    });
  }
}

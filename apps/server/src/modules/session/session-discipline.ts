// Kick và từ chối gói tin của một phiên (PROTOCOL.md mục 3.2–3.5, 5.15; D-08, A-201, A-202, A-209). Tách khỏi
// SessionLifecycle để pipeline và handler dùng được mà không tạo vòng phụ thuộc DI (lifecycle cài pipeline).
// - kick: một lần mỗi phiên; `kicked` rồi `socket.disconnect(true)` (engine.io xả `kicked` trước khi đóng); log + audit.
// - reject: có ack → ack lỗi (đúng một lần); không ack → `error` (≤ 1/s/mã); mã tính vi phạm → ViolationTracker,
//   mỗi lần được tính ghi một dòng `protocol_violation` kèm `suppressed`; đủ ngưỡng → kick PROTOCOL_VIOLATION.
import { type AckCallback, type ErrorCode, isViolationCode, type KickReason } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit';
import { GAME_CLOCK, type GameClock } from '../world';
import { KICK_MESSAGE, SOCKET_ERROR_MESSAGE } from './socket-messages';
import type { SessionControl, SocketSession } from './socket-session';

/** Trường log thêm cho INVALID_PAYLOAD: chỉ `issues[0].path` và `issues[0].code`, không bao giờ nguyên payload. */
export interface RejectLogDetail {
  path?: string;
  zodCode?: string;
}

const idsOf = (s: SocketSession): { socketId: string; accountId: string; characterId: string } => ({
  socketId: s.socket.id,
  accountId: s.accountId,
  characterId: s.characterId,
});

@Injectable()
export class SessionDiscipline implements SessionControl {
  private readonly logger = new Logger('SessionDiscipline');

  constructor(
    private readonly audit: AuditService,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
  ) {}

  /** `atMs`: mốc đã dùng để quyết định kick (reject), để số đếm trong audit tính ở cùng cửa sổ; mặc định giờ lúc gọi. */
  kick(session: SocketSession, reason: KickReason, atMs?: number): void {
    if (session.kickReason !== null) return;
    session.kickReason = reason;
    session.socket.emit('kicked', { reason, message: KICK_MESSAGE[reason] });
    this.logger.log({ msg: 'session.kick', reason, ...idsOf(session) });
    const at = atMs ?? this.clock.now();
    const counts = reason === 'PROTOCOL_VIOLATION' ? { counts: session.violations.counts(at) } : {};
    this.audit.record({
      action: 'session.kick',
      actorAccountId: session.accountId,
      characterId: session.characterId,
      targetType: 'account',
      targetId: session.accountId,
      ip: session.ip,
      meta: { reason, ...counts },
    });
    if (session.socket.connected) session.socket.disconnect(true);
    else session.socket.conn.close(); // chưa có `connection` (socket vừa gắn): đóng transport
  }

  reject(
    session: SocketSession,
    code: ErrorCode,
    event: string,
    ack?: AckCallback,
    retryAfterMs?: number,
    detail: RejectLogDetail = {},
    atMs?: number,
  ): void {
    // Vi phạm phát hiện trong tick mang mốc tick (`atMs`), để bộ gộp và bộ hãm `error` dùng đúng mốc của nơi phát hiện.
    const now = atMs ?? this.clock.now();
    if (ack !== undefined) {
      ack({ ok: false, code, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) });
    } else if (session.errors.shouldEmit(code, now)) {
      session.socket.emit('error', { code, message: SOCKET_ERROR_MESSAGE[code], event });
    }
    if (!isViolationCode(code)) return;
    const outcome = session.violations.record(code, event, now);
    if (outcome.counted) {
      this.logger.warn({
        msg: 'protocol_violation',
        code,
        ...idsOf(session),
        event,
        suppressed: outcome.suppressed,
        ...detail,
      });
    }
    if (outcome.kick) this.kick(session, 'PROTOCOL_VIOLATION', now);
  }
}

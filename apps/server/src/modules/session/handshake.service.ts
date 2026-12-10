// Middleware handshake của namespace `/game` (PROTOCOL.md mục 2.2, NT1-49): chạy tuần tự, dừng ở bước hỏng đầu tiên.
// Đang tắt server → INTERNAL trước mọi bước (A-296). 0 rate theo IP → 1 phiên bản (A-193) → 2 JWT → 3 rate theo tài khoản → [khoá tài khoản] 4 thu hồi → 5–7 một truy vấn
// tài khoản + nhân vật → vị trí nạp → 8 lập kế hoạch → 9 sức chứa → 10 SessionAttacher → `next()`.
// Mọi lần chờ đi qua hạn tổng 8 s (A-196). Không bao giờ ném lỗi: lỗi lạ → log `session.handshake_error` + INTERNAL.
// Socket bị từ chối không để lại gì trong Redis hay RAM (presence chỉ ghi sau khi gắn thành công, A-212).
import { type AccessTokenClaims, ErrorCode, type HandshakeErrorCode } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ExtendedError } from 'socket.io';
import { normalizeIp } from '../../common/http/client-ip';
import { describeError } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { AccessTokenVerifier } from '../auth';
import { CharacterRepository } from '../character';
import { MapService } from '../map';
import { ServerStatusService } from '../server-status';
import { AccountLocks, GAME_CLOCK, type GameClock, type GameSocket, LockWaitTimeoutError } from '../world';
import { SocketConnectionLimiter } from './connection-limiter';
import {
  isProtocolAccepted,
  parseHandshakeCharacter,
  parseHandshakeToken,
  parseHandshakeVersion,
} from './handshake-auth';
import { createHandshakeDeadline, type HandshakeDeadline } from './handshake-deadline';
import { HandshakeRejection, toConnectError } from './handshake-rejection';
import { checkPlayLoad, resolveRowPosition } from './play-load';
import { SessionRevocationCheck } from './revocation-check';
import { SessionAttacher } from './session-attacher';
import { SessionPlanStep } from './session-plan-step';
import { ShutdownGate } from './shutdown-gate';
import { HANDSHAKE_ERROR_MESSAGE } from './socket-messages';

type Next = (err?: ExtendedError) => void;

/** Mã từ chối "bình thường" ghi log mức info; INTERNAL ghi warn. */
const isExpected = (code: HandshakeErrorCode): boolean => code !== ErrorCode.INTERNAL;

@Injectable()
export class HandshakeService {
  private readonly logger = new Logger('HandshakeService');

  constructor(
    private readonly limiter: SocketConnectionLimiter,
    private readonly verifier: AccessTokenVerifier,
    private readonly locks: AccountLocks,
    private readonly revocation: SessionRevocationCheck,
    private readonly characters: CharacterRepository,
    private readonly serverStatus: ServerStatusService,
    private readonly maps: MapService,
    private readonly planStep: SessionPlanStep,
    private readonly attacher: SessionAttacher,
    private readonly gate: ShutdownGate,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  async run(socket: GameSocket, next: Next): Promise<void> {
    const ip = normalizeIp(socket.handshake.address);
    const auth: unknown = socket.handshake.auth;
    const deadline = createHandshakeDeadline(this.clock);
    let accountId: string | undefined;
    try {
      if (this.gate.closing) throw new HandshakeRejection('INTERNAL'); // đang tắt server (A-296)
      await deadline.run(this.limiter.consumeIp(ip), 'rate_ip'); // 0
      const version = parseHandshakeVersion(auth); // 1
      if (version === null || !isProtocolAccepted(version, this.config.MIN_CLIENT_VERSION)) {
        throw new HandshakeRejection('PROTOCOL_MISMATCH');
      }
      const claims = this.verify(auth); // 2
      accountId = claims.sub;
      await deadline.run(this.limiter.consumeAccount(claims.sub), 'rate_account'); // 3
      await this.locks.runExclusive(
        claims.sub,
        () => this.lockedSteps(socket, ip, auth, claims, deadline, next),
        deadline.remainingMs(),
      );
    } catch (err) {
      await this.rejectSafely(err, next, ip, accountId, deadline);
    }
  }

  private verify(auth: unknown): AccessTokenClaims {
    const token = parseHandshakeToken(auth);
    if (token === null) throw new HandshakeRejection('AUTH_INVALID');
    const check = this.verifier.verify(token);
    if (!check.ok) throw new HandshakeRejection(check.code);
    return check.claims;
  }

  /** Bước 4–10, trong khoá theo tài khoản; `next()` gọi ngay sau đoạn đồng bộ của bước 10, trước khi nhả khoá. */
  private async lockedSteps(
    socket: GameSocket,
    ip: string,
    auth: unknown,
    claims: AccessTokenClaims,
    deadline: HandshakeDeadline,
    next: Next,
  ): Promise<void> {
    await deadline.run(this.revocation.assertActive(claims.sid, claims.iat), 'revocation'); // 4
    const load = await deadline.run(this.characters.loadForPlay(claims.sub, parseHandshakeCharacter(auth)), 'load');
    const { row, role } = checkPlayLoad(load, this.serverStatus.isMaintenanceMode()); // 5–7
    const position = resolveRowPosition(this.maps, row, this.logger);
    const plan = await this.planStep.plan({ accountId: claims.sub, characterId: row.id }, deadline); // 8
    this.planStep.assertCapacity(plan, position.map.mapId); // 9
    await this.attacher.attach({ socket, ip, claims, role, row, position, plan }, deadline); // 10
    next();
  }

  private async rejectSafely(
    err: unknown,
    next: Next,
    ip: string,
    accountId: string | undefined,
    deadline: HandshakeDeadline,
  ): Promise<void> {
    let code: HandshakeErrorCode = 'INTERNAL';
    let retryAfterMs: number | undefined;
    let message: string = HANDSHAKE_ERROR_MESSAGE.INTERNAL;
    try {
      const rejection = this.toRejection(err);
      code = rejection.code;
      retryAfterMs = rejection.retryAfterMs;
      message = code === 'MAINTENANCE' ? await this.maintenanceMessage(deadline) : HANDSHAKE_ERROR_MESSAGE[code];
      const fields = { msg: 'session.handshake_rejected', code, ip, ...(accountId !== undefined ? { accountId } : {}) };
      if (isExpected(code)) this.logger.log(fields);
      else this.logger.warn(fields);
    } finally {
      next(toConnectError(code, message, retryAfterMs));
    }
  }

  private toRejection(err: unknown): HandshakeRejection {
    if (err instanceof HandshakeRejection) return err;
    if (err instanceof LockWaitTimeoutError) {
      this.logger.warn({ msg: 'session.handshake_timeout', step: 'lock' });
      return new HandshakeRejection('INTERNAL');
    }
    this.logger.error({ msg: 'session.handshake_error', error: describeError(err) });
    return new HandshakeRejection('INTERNAL');
  }

  /** A-210: nội dung thông báo bảo trì đang hiệu lực; không đọc được → câu mặc định. */
  private async maintenanceMessage(deadline: HandshakeDeadline): Promise<string> {
    try {
      const status = await deadline.run(this.serverStatus.getPublicStatus(), 'maintenance_message');
      return status.maintenance.message ?? HANDSHAKE_ERROR_MESSAGE.MAINTENANCE;
    } catch {
      return HANDSHAKE_ERROR_MESSAGE.MAINTENANCE;
    }
  }
}

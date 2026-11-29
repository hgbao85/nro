// JwtAuthGuard (PROTOCOL.md mục 10.1): `Authorization: Bearer <accessToken>` → kiểm HS256 + exp → Redis
// `auth:revoked:sid:{sid}` (phiên đã thu hồi bị chặn ngay ở request đầu tiên, D-30) → gán `req.auth`. Sid vừa thu
// hồi mà Redis chưa ghi được key (PendingRevocations) cũng bị chặn, kể cả khi Redis đang lỗi. Ngay sau khởi động, khi
// danh sách chờ chưa nạp lại xong từ DB, access token cấp trước lúc khởi động → 503 (A-181).
// Thiếu/sai Bearer hoặc sid đã thu hồi → 401 AUTH_INVALID; chỉ hết hạn → 401 AUTH_EXPIRED.
// Redis không sẵn sàng → 503 SERVICE_UNAVAILABLE (fail-closed, A-51, ARCHITECTURE.md mục 11.3).
import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../infra/redis/redis.service';
import { AppError } from '../errors/app-error';
import type { AppRequest } from '../http/app-request';
import { describeError } from '../utils/describe-error';
import { AccessTokenVerifier } from './access-token-verifier';
import { PendingRevocations } from './pending-revocations';
import { revokedSessionKey } from './revoked-session';

const BEARER_RE = /^Bearer ([A-Za-z0-9_\-.]+)$/;

export function bearerTokenOf(header: string | undefined): string | undefined {
  if (header === undefined) return undefined;
  return BEARER_RE.exec(header.trim())?.[1];
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger('JwtAuthGuard');

  constructor(
    private readonly verifier: AccessTokenVerifier,
    private readonly redis: RedisService,
    private readonly pending: PendingRevocations,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AppRequest>();
    const token = bearerTokenOf(req.headers.authorization);
    if (token === undefined) throw new AppError('AUTH_INVALID');
    const checked = this.verifier.verify(token);
    if (!checked.ok) throw new AppError(checked.code);
    const { sub, sid, role, iat } = checked.claims;
    if (await this.isRevoked(sid, iat)) throw new AppError('AUTH_INVALID');
    req.auth = { accountId: sub, sessionId: sid, role };
    return true;
  }

  private async isRevoked(sid: string, issuedAtSec: number): Promise<boolean> {
    if (this.pending.has(sid)) return true;
    // token cấp trước lúc khởi động khi danh sách chờ chưa nạp lại xong từ DB (A-181): chưa biết, fail-closed
    if (this.pending.awaitingReload(issuedAtSec)) throw AppError.serviceUnavailable();
    if (!this.redis.isReady) throw AppError.serviceUnavailable();
    try {
      return (await this.redis.client.exists(revokedSessionKey(sid))) === 1;
    } catch (err) {
      this.logger.warn({ msg: 'auth.revoked_check_failed', error: describeError(err) });
      throw AppError.serviceUnavailable();
    }
  }
}

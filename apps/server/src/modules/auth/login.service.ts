// POST /api/auth/login (PROTOCOL.md mục 10.5, P1-19). Sau rate limit IP và zod, đúng thứ tự:
// giữ chỗ lần thử (nguyên tử: đang khoá → 429 TOO_MANY_ATTEMPTS + thời gian khoá còn lại; số lần sai + số lần thử
// đang verify đã đủ LOGIN_MAX_FAILS → 429 với Retry-After ngắn, A-180) → argon2id verify (hash giả khi không có tài
// khoản; xong quá hạn giữ chỗ → 503, kết quả bị bỏ) → sai: lần sai thứ LOGIN_MAX_FAILS thì khoá, 401
// INVALID_CREDENTIALS (y hệt cho tài khoản không tồn tại) → đúng: reset bộ đếm → BANNED 403 → bảo trì và không phải
// ADMIN 503 → tạo auth_sessions (gen 0) trong transaction chỉ ghi khi `password_hash` vẫn là hash vừa verify (đặt lại
// mật khẩu commit giữa chừng → 401, A-182) → audit.
import type { LoginRequestSchema } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from '../../common/errors/app-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuditEntry } from '../audit/audit-entry';
import { AccountRepository, type AccountWithHash } from '../account/account.repository';
import { AccessTokenIssuer } from './access-token-issuer';
import type { AuthResult } from './auth-result';
import { AuthSessionService, type IssuedSession } from './auth-session.service';
import { DummyPasswordHash } from './dummy-password';
import { LoginLockoutService, type LockoutSubject } from './login-lockout.service';
import { verifyPassword } from './password-hasher';
import type { RequestMeta } from './request-meta';

export type LoginInput = z.output<typeof LoginRequestSchema>;

type LoginFailReason = 'INVALID_CREDENTIALS' | 'ACCOUNT_BANNED' | 'MAINTENANCE';

@Injectable()
export class LoginService {
  constructor(
    @InjectConfig() private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly accounts: AccountRepository,
    private readonly lockout: LoginLockoutService,
    private readonly dummyHash: DummyPasswordHash,
    private readonly sessions: AuthSessionService,
    private readonly tokens: AccessTokenIssuer,
    private readonly audit: AuditService,
  ) {}

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthResult> {
    const account = await this.accounts.findForLogin(input.login);
    const subject: LockoutSubject =
      account === null ? { kind: 'unknown', loginKey: input.login } : { kind: 'account', accountId: account.id };

    const reservation = await this.lockout.reserveAttempt(subject);
    if (reservation.kind === 'blocked') throw AppError.rateLimited(reservation.retryAfterSec, 'TOO_MANY_ATTEMPTS');
    const { ticket } = reservation;

    let valid: boolean;
    try {
      valid = await verifyPassword(account?.passwordHash ?? (await this.dummyHash.get()), input.password);
    } catch (err) {
      await this.lockout.releaseAttempt(ticket); // không throw: chỗ đã giữ luôn được trả (hoặc tự hết hạn)
      throw err;
    }
    const outcome = await this.lockout.settle(ticket, account !== null && valid);
    if (outcome.kind === 'expired') throw AppError.serviceUnavailable(); // không lộ kết quả verify (A-180)
    if (outcome.kind === 'locked') throw AppError.rateLimited(outcome.retryAfterSec, 'TOO_MANY_ATTEMPTS');
    if (account === null || outcome.kind === 'failure') {
      this.recordFailure(account, meta, 'INVALID_CREDENTIALS');
      if (outcome.kind === 'failure' && outcome.lockedNow) {
        this.audit.record(this.entry('auth.login.locked', account?.id ?? null, meta));
      }
      throw new AppError('INVALID_CREDENTIALS');
    }

    if (account.status === 'BANNED') {
      this.recordFailure(account, meta, 'ACCOUNT_BANNED');
      throw new AppError('ACCOUNT_BANNED');
    }
    if (this.config.MAINTENANCE_MODE && account.role !== 'ADMIN') {
      this.recordFailure(account, meta, 'MAINTENANCE');
      throw new AppError('MAINTENANCE');
    }

    const now = new Date();
    const session = await this.createSession(account, input.rememberMe, meta, now);
    if (session === null) {
      this.recordFailure(account, meta, 'INVALID_CREDENTIALS'); // mật khẩu vừa được đặt lại sau lúc verify
      throw new AppError('INVALID_CREDENTIALS');
    }
    this.audit.record({
      ...this.entry('auth.login.success', account.id, meta),
      targetType: 'session',
      targetId: session.sessionId,
      meta: { rememberMe: input.rememberMe },
    });
    const accessToken = this.tokens.issue({ accountId: account.id, sid: session.sessionId, role: account.role });
    const { passwordHash: _omit, ...record } = account;
    return { account: record, session, accessToken };
  }

  /**
   * Tạo phiên gen 0 + `last_login_at` trong một transaction, chỉ khi mật khẩu chưa đổi kể từ lúc verify (A-182): UPDATE
   * có điều kiện khoá dòng `accounts` tới khi commit, xung đột với `FOR UPDATE` của đặt lại mật khẩu. Đặt lại commit
   * trước → UPDATE kiểm lại trên bản mới, 0 dòng → null; đăng nhập commit trước → đặt lại thấy phiên này và thu hồi nó.
   */
  private createSession(
    account: AccountWithHash,
    rememberMe: boolean,
    meta: RequestMeta,
    now: Date,
  ): Promise<IssuedSession | null> {
    const { data, issued } = this.sessions.prepare(account.id, rememberMe, meta, now);
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.accounts.touchLastLoginIfPassword(tx, account.id, account.passwordHash, now))) return null;
      await tx.authSession.create({ data, select: { id: true } });
      return issued;
    });
  }

  /** Tài khoản không tồn tại: actorAccountId = NULL và KHÔNG lưu chuỗi đăng nhập đã gõ (DATABASE.md mục 4.14). */
  private recordFailure(account: AccountWithHash | null, meta: RequestMeta, reason: LoginFailReason): void {
    this.audit.record({ ...this.entry('auth.login.fail', account?.id ?? null, meta), meta: { reason } });
  }

  private entry(action: string, actorAccountId: string | null, meta: RequestMeta): AuditEntry {
    return { action, actorAccountId, ip: meta.ip, userAgent: meta.userAgent };
  }
}

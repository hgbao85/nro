// POST /api/auth/register (PROTOCOL.md mục 10.5, P1-18): đăng ký xong là đăng nhập luôn (cookie phiên, gen 0).
// Thứ tự sau zod: bảo trì (503, tài khoản mới luôn là PLAYER, D-14) → điều khoản (409 TERMS_OUTDATED) → trùng
// (409, kiểm trước khi băm) → argon2id → transaction tạo account + auth_sessions (P2002 khi song song → 409).
import type { RegisterRequestSchema } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import { AppError } from '../../common/errors/app-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ACCOUNT_RECORD_SELECT, AccountRepository } from '../account/account.repository';
import { ServerStatusService } from '../server-status/server-status.service';
import { AccessTokenIssuer } from './access-token-issuer';
import type { AuthResult } from './auth-result';
import { AuthSessionService } from './auth-session.service';
import { hashPassword } from './password-hasher';
import { accountTakenCode } from './prisma-unique';
import type { RequestMeta } from './request-meta';

export type RegisterInput = z.output<typeof RegisterRequestSchema>;

@Injectable()
export class RegisterService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectConfig() private readonly config: AppConfig,
    private readonly accounts: AccountRepository,
    private readonly sessions: AuthSessionService,
    private readonly tokens: AccessTokenIssuer,
    private readonly audit: AuditService,
    private readonly serverStatus: ServerStatusService,
  ) {}

  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthResult> {
    if (this.config.MAINTENANCE_MODE) throw new AppError('MAINTENANCE');
    const termsVersion = await this.serverStatus.currentTermsVersion();
    if (input.termsVersion !== termsVersion) throw new AppError('TERMS_OUTDATED');
    // username luôn chữ thường theo regex nên username_normalized = username (DATABASE.md mục 4.1).
    const usernameNormalized = input.username;
    const taken = await this.accounts.findTakenField(usernameNormalized, input.email);
    if (taken !== null) throw new AppError(taken);

    const passwordHash = await hashPassword(input.password);
    const now = new Date();
    let created;
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const account = await tx.account.create({
          data: {
            username: input.username,
            usernameNormalized,
            email: input.email,
            passwordHash,
            termsVersion,
            termsAcceptedAt: now,
            lastLoginAt: now,
          },
          select: ACCOUNT_RECORD_SELECT,
        });
        const { data, issued } = this.sessions.prepare(account.id, false, meta, now);
        await tx.authSession.create({ data, select: { id: true } });
        return { account, session: issued };
      });
    } catch (err) {
      const code = accountTakenCode(err);
      if (code !== null) throw new AppError(code);
      throw err;
    }

    this.audit.record({
      action: 'auth.register',
      actorAccountId: created.account.id,
      targetType: 'account',
      targetId: created.account.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { termsVersion },
    });
    const accessToken = this.tokens.issue({
      accountId: created.account.id,
      sid: created.session.sessionId,
      role: created.account.role,
    });
    return { ...created, accessToken };
  }
}

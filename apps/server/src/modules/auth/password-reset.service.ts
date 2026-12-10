// Quên / đặt lại mật khẩu (PROTOCOL.md mục 10.5, P1-21; D-13, D-30; DATABASE.md mục 4.1, 12.1):
// - forgot: phản hồi 200 ngay sau rate limit; tra tài khoản, tạo token và gửi SMTP chạy nền (không await trong request)
//   để thời gian phản hồi như nhau dù email có tồn tại hay không. Token 256-bit base64url (43 ký tự), DB chỉ lưu
//   SHA-256, hạn RESET_TOKEN_TTL_MIN; yêu cầu mới vô hiệu mọi token chưa dùng trước đó của cùng tài khoản (transaction
//   khoá dòng tài khoản `FOR UPDATE`, nên 2 yêu cầu đồng thời vẫn chỉ để lại 1 token sống).
// - reset: token sai/hết hạn/đã dùng → 400 RESET_TOKEN_INVALID; đúng → đổi hash argon2id, tiêu thụ token (UPDATE có
//   điều kiện, đúng 1 dòng), thu hồi MỌI phiên của tài khoản (Redis auth:revoked:sid + SessionRevoked → kick socket).
//   Sau commit, Redis lỗi không làm request thất bại: thu hồi vẫn có hiệu lực (session-revoker.service.ts).
import { randomBytes } from 'node:crypto';
import { type BeforeApplicationShutdown, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AppError } from '../../common/errors/app-error';
import { describeError, describeErrorKind } from '../../common/utils/describe-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { MailService } from '../../infra/mail/mail.service';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AccountRepository } from '../account/account.repository';
import { LoginLockoutService } from './login-lockout.service';
import { hashPassword } from './password-hasher';
import { buildPasswordResetMail, passwordResetLink } from './password-reset-mail';
import { sha256Hex } from './refresh-token';
import type { RequestMeta } from './request-meta';
import { SessionRevoker } from './session-revoker.service';

const RESET_TOKEN_BYTES = 32; // 256-bit → 43 ký tự base64url (RESET_TOKEN_REGEX của @dw/shared)
/** Hạn chờ yêu cầu nền ở hook tắt server (auth không import session; cùng giá trị SHUTDOWN_STEP_TIMEOUT_MS, A-300). */
export const PASSWORD_RESET_SHUTDOWN_FLUSH_MS = 1_500;

@Injectable()
export class PasswordResetService implements BeforeApplicationShutdown {
  private readonly logger = new Logger('PasswordResetService');
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    @InjectConfig() private readonly config: AppConfig,
    private readonly accounts: AccountRepository,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly revoker: SessionRevoker,
    private readonly lockout: LoginLockoutService,
  ) {}

  /** Không bao giờ ném lỗi và không chờ: mọi lỗi nền chỉ được log, không kèm message (có thể chứa email). */
  requestReset(email: string, meta: RequestMeta): void {
    const task: Promise<void> = this.issueAndSend(email, meta)
      .catch((err: unknown) => {
        this.logger.warn({ msg: 'auth.password_reset.request_failed', error: describeErrorKind(err) });
      })
      .finally(() => this.pending.delete(task));
    this.pending.add(task);
  }

  /** Chờ các yêu cầu nền đang chạy (trong test; không có hạn). */
  async flush(): Promise<void> {
    await Promise.allSettled([...this.pending]);
  }

  /**
   * Khi tắt server chỉ chờ có hạn (A-300): SMTP chậm có thể giữ một lần gửi hơn 20 s, mà hook này chạy sau
   * GameShutdownService trong chốt 15 s (cộng mọi hạn chờ khi tắt: 10 + 1,5 + 1,5 audit chung + 1,5 này = 14,5 s).
   * Quá hạn thì log `auth.password_reset.flush_timeout` và để Nest đi tiếp.
   */
  async beforeApplicationShutdown(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), PASSWORD_RESET_SHUTDOWN_FLUSH_MS);
    });
    try {
      if (await Promise.race([this.flush().then(() => false), timedOut])) {
        this.logger.warn({ msg: 'auth.password_reset.flush_timeout', pending: this.pending.size });
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async completeReset(token: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const tokenHash = sha256Hex(token);
    const now = new Date();
    // Kiểm rẻ trước khi băm argon2 (token sai không tốn CPU); UPDATE có điều kiện bên dưới mới là chốt chặn thật.
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { accountId: true, usedAt: true, expiresAt: true },
    });
    if (row === null || row.usedAt !== null || row.expiresAt <= now) throw new AppError('RESET_TOKEN_INVALID');
    const passwordHash = await hashPassword(newPassword);

    const revoked = await this.prisma.$transaction(async (tx) => {
      await lockAccountRow(tx, row.accountId); // cùng thứ tự khoá với yêu cầu quên mật khẩu (không deadlock)
      const revokedAt = new Date(); // sau khi chờ khoá dòng (không phải lúc bắt đầu request, trước khi băm argon2)
      const consumed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) throw new AppError('RESET_TOKEN_INVALID'); // request song song đã dùng trước
      await tx.passwordResetToken.updateMany({
        where: { accountId: row.accountId, usedAt: null },
        data: { usedAt: now },
      });
      await tx.account.update({
        where: { id: row.accountId },
        data: { passwordHash, passwordChangedAt: now },
        select: { id: true },
      });
      return this.revoker.markRevoked(tx, { accountId: row.accountId }, 'PASSWORD_RESET', revokedAt);
    });

    // Sau commit: hạn của danh sách chờ và key Redis tính từ lúc này (session-revoker.service.ts).
    await this.revoker.propagate(
      revoked.map((s) => s.id),
      'PASSWORD_RESET',
    );
    // Đặt lại thành công chứng minh quyền với email: gỡ khoá tạm đăng nhập để người chơi vào được ngay. Redis lỗi ở
    // bước này không làm hỏng việc đặt lại đã commit (khoá tạm tự hết hạn sau LOGIN_LOCK_MIN).
    try {
      await this.lockout.clear({ kind: 'account', accountId: row.accountId });
    } catch (err) {
      this.logger.warn({ msg: 'auth.password_reset.lockout_clear_failed', error: describeError(err) });
    }
    this.audit.record({
      action: 'auth.password_reset.complete',
      actorAccountId: row.accountId,
      targetType: 'account',
      targetId: row.accountId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { revokedSessions: revoked.length },
    });
  }

  private async issueAndSend(email: string, meta: RequestMeta): Promise<void> {
    const account = await this.accounts.findByEmail(email);
    if (account === null) return;
    const token = randomBytes(RESET_TOKEN_BYTES).toString('base64url');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.config.RESET_TOKEN_TTL_MIN * 60_000);
    await this.prisma.$transaction(async (tx) => {
      await lockAccountRow(tx, account.id); // tuần tự hoá theo tài khoản: token mới nhất là token sống duy nhất
      await tx.passwordResetToken.updateMany({
        where: { accountId: account.id, usedAt: null },
        data: { usedAt: now },
      });
      await tx.passwordResetToken.create({
        data: { accountId: account.id, tokenHash: sha256Hex(token), expiresAt, requestIp: meta.ip },
        select: { id: true },
      });
    });
    this.audit.record({
      action: 'auth.password_reset.request',
      actorAccountId: account.id,
      targetType: 'account',
      targetId: account.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    const link = passwordResetLink(this.config.PUBLIC_APP_URL, token);
    await this.mail.send(buildPasswordResetMail(account.email, link, this.config.RESET_TOKEN_TTL_MIN));
  }
}

/** `SELECT … FOR UPDATE` dòng tài khoản trong transaction (cùng cách tạo nhân vật tuần tự hoá theo tài khoản). */
async function lockAccountRow(tx: Prisma.TransactionClient, accountId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${accountId}::uuid FOR UPDATE`;
}

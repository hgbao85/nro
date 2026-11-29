// Phiên đăng nhập = một họ refresh token = một dòng auth_sessions (D-12, D-43; DATABASE.md mục 4.1):
// tạo phiên gen 0, xoay vòng compare-and-swap (thứ tự đúng PROTOCOL.md mục 10.5), đăng xuất.
import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ACCOUNT_RECORD_SELECT, type AccountRecord } from '../account/account.repository';
import { constantTimeEqual, issueRefreshToken, MAX_REFRESH_GEN, sha256Hex, verifyRefreshToken } from './refresh-token';
import type { RequestMeta } from './request-meta';
import { SessionRevoker } from './session-revoker.service';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export interface IssuedSession {
  sessionId: string;
  refreshToken: string;
  rememberMe: boolean;
  expiresAt: Date;
  /** Thời điểm cấp token: Max-Age của cookie "ghi nhớ" tính từ đây (đăng nhập → đúng 30 ngày). */
  issuedAt: Date;
}

export type RotateFailureCode = 'REFRESH_INVALID' | 'ACCOUNT_BANNED' | 'MAINTENANCE';

/** REFRESH_INVALID → 401 + xoá cookie; ACCOUNT_BANNED (403) / MAINTENANCE (503) → không xoay, không Set-Cookie. */
export type RotateResult =
  { ok: false; code: RotateFailureCode } | { ok: true; account: AccountRecord; session: IssuedSession };

const INVALID: RotateResult = { ok: false, code: 'REFRESH_INVALID' };

@Injectable()
export class AuthSessionService {
  private readonly logger = new Logger('AuthSessionService');

  constructor(
    private readonly prisma: PrismaService,
    @InjectConfig() private readonly config: AppConfig,
    private readonly revoker: SessionRevoker,
    private readonly audit: AuditService,
  ) {}

  /** Hạn tuyệt đối: ghi nhớ +REFRESH_TTL_REMEMBER_DAYS, không ghi nhớ +REFRESH_TTL_SESSION_HOURS (D-12). */
  expiresAtFor(rememberMe: boolean, now: Date): Date {
    const ttlMs = rememberMe
      ? this.config.REFRESH_TTL_REMEMBER_DAYS * DAY_MS
      : this.config.REFRESH_TTL_SESSION_HOURS * HOUR_MS;
    return new Date(now.getTime() + ttlMs);
  }

  /** Sinh `id` trước, cấp token gen 0 rồi mới có dòng để ghi (ghi trong transaction của đăng ký và của đăng nhập). */
  prepare(
    accountId: string,
    rememberMe: boolean,
    meta: RequestMeta,
    now: Date,
  ): { data: Prisma.AuthSessionUncheckedCreateInput; issued: IssuedSession } {
    const id = randomUUID();
    const refreshToken = issueRefreshToken(this.config.REFRESH_TOKEN_SECRET, id, 0);
    const expiresAt = this.expiresAtFor(rememberMe, now);
    const data: Prisma.AuthSessionUncheckedCreateInput = {
      id,
      accountId,
      refreshTokenHash: sha256Hex(refreshToken),
      currentGen: 0,
      rememberMe,
      expiresAt,
      lastUsedAt: now,
      userAgent: meta.userAgent,
      ip: meta.ip,
    };
    return { data, issued: { sessionId: id, refreshToken, rememberMe, expiresAt, issuedAt: now } };
  }

  async rotate(rawToken: string | undefined, meta: RequestMeta, now: Date = new Date()): Promise<RotateResult> {
    // 1. Định dạng + MAC (hằng thời gian) trước mọi truy vấn DB. Sai → 401, không thu hồi gì (D-43).
    if (rawToken === undefined) return INVALID;
    const parsed = verifyRefreshToken(this.config.REFRESH_TOKEN_SECRET, rawToken);
    if (parsed === null) return INVALID;

    // 2. Phiên theo sid: không có, đã thu hồi hoặc quá hạn tuyệt đối → 401.
    const session = await this.prisma.authSession.findUnique({
      where: { id: parsed.sid },
      select: {
        id: true,
        currentGen: true,
        refreshTokenHash: true,
        rememberMe: true,
        revokedAt: true,
        expiresAt: true,
        account: { select: ACCOUNT_RECORD_SELECT },
      },
    });
    if (session === null || session.revokedAt !== null || session.expiresAt <= now) return INVALID;

    // 3. MAC đúng nhưng thế hệ cũ (cách bao nhiêu vòng cũng vậy) = dùng lại → thu hồi cả họ token (D-12, D-43).
    if (parsed.gen < session.currentGen) {
      await this.revokeForReuse(
        session.id,
        session.account.id,
        { gen: parsed.gen, currentGen: session.currentGen },
        meta,
      );
      return INVALID;
    }
    // 4. gen tương lai hoặc hash khác: chỉ xảy ra khi lộ REFRESH_TOKEN_SECRET → 401, không thu hồi, log warn.
    const oldHash = sha256Hex(rawToken);
    if (parsed.gen > session.currentGen || !constantTimeEqual(oldHash, session.refreshTokenHash)) {
      this.logger.warn({ msg: 'auth.refresh.unexpected_token', sid: session.id, gen: parsed.gen });
      return INVALID;
    }

    // 5. Ban rồi bảo trì, kiểm TRƯỚC khi xoay (cùng thứ tự với login): token cũ vẫn dùng được sau đó (D-43).
    //    Khoá tạm đăng nhập auth:lock:acc (D-13) KHÔNG chặn refresh (D-44).
    if (session.account.status === 'BANNED') return { ok: false, code: 'ACCOUNT_BANNED' };
    if (this.config.MAINTENANCE_MODE && session.account.role !== 'ADMIN') return { ok: false, code: 'MAINTENANCE' };
    if (parsed.gen >= MAX_REFRESH_GEN) return INVALID; // hết dải int4: đăng nhập lại

    // 6. Compare-and-swap currentGen → gen + 1 cùng hash token mới; thua = request khác đã xoay đúng token này.
    const nextGen = parsed.gen + 1;
    const refreshToken = issueRefreshToken(this.config.REFRESH_TOKEN_SECRET, session.id, nextGen);
    const { count } = await this.prisma.authSession.updateMany({
      where: { id: session.id, currentGen: parsed.gen, refreshTokenHash: oldHash, revokedAt: null },
      data: { currentGen: nextGen, refreshTokenHash: sha256Hex(refreshToken), lastUsedAt: now },
    });
    if (count !== 1) {
      await this.revokeForReuse(session.id, session.account.id, { gen: parsed.gen, currentGen: nextGen }, meta);
      return INVALID;
    }
    const issued: IssuedSession = {
      sessionId: session.id,
      refreshToken,
      rememberMe: session.rememberMe,
      expiresAt: session.expiresAt,
      issuedAt: now,
    };
    return { ok: true, account: session.account, session: issued };
  }

  /** Đăng xuất: sid lấy từ cookie SAU khi kiểm MAC; MAC sai hoặc thiếu cookie → không thu hồi gì (D-43). */
  async logout(rawToken: string | undefined, meta: RequestMeta): Promise<void> {
    const parsed = rawToken === undefined ? null : verifyRefreshToken(this.config.REFRESH_TOKEN_SECRET, rawToken);
    if (parsed === null) return;
    const revoked = await this.revoker.revoke([parsed.sid], 'LOGOUT');
    for (const row of revoked) {
      this.audit.record({
        action: 'auth.logout',
        actorAccountId: row.accountId,
        targetType: 'session',
        targetId: row.id,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    }
  }

  private async revokeForReuse(
    sid: string,
    accountId: string,
    gens: { gen: number; currentGen: number },
    meta: RequestMeta,
  ): Promise<void> {
    const revoked = await this.revoker.revoke([sid], 'TOKEN_REUSE');
    this.logger.warn({ msg: 'auth.refresh.reuse_detected', sid, accountId, ...gens });
    if (revoked.length === 0) return; // đã bị thu hồi bởi request khác: không ghi audit trùng
    this.audit.record({
      action: 'auth.refresh.reuse_detected',
      actorAccountId: accountId,
      targetType: 'session',
      targetId: sid,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: gens,
    });
  }
}

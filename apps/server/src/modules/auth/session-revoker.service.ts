// Thu hồi phiên (logout, đặt lại mật khẩu, phát hiện dùng lại refresh token; DATABASE.md mục 4.1, D-30):
// 1) DB: `revokedAt`, `revokeReason` cho các phiên còn hiệu lực (nguồn sự thật — refresh bị chặn kể cả khi Redis mất);
// 2) sau commit: sid vào PendingRevocations (JwtAuthGuard chặn access token cũ ngay, kể cả khi Redis lỗi);
// 3) DomainEventBus: `SessionRevoked { sids }` → gateway (M3) kick socket của từng sid (không cần Redis);
// 4) Redis: `auth:revoked:sid:{sid}` TTL ACCESS_TOKEN_TTL_SEC + 5 s tính từ bước 2 (sau commit, nên phủ mọi access
//    token đã cấp cho sid); lỗi thì RevokedKeyOutbox thử lại nền với TTL còn lại.
// Bước 2–4 luôn chạy cho mọi sid được yêu cầu (idempotent) và không bao giờ throw: thao tác đã commit ở DB không bị
// biến thành 503 vì Redis lỗi (ARCHITECTURE.md mục 11.3).
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DomainEventBus } from '../../common/events/domain-event-bus';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { RevokedKeyOutbox } from './revoked-key-outbox.service';

/** Lý do thu hồi ở GĐ1; trùng tên giữa enum `SessionRevokeReason` (DB) và event `SessionRevoked`. */
export type RevokeReason = 'LOGOUT' | 'TOKEN_REUSE' | 'PASSWORD_RESET';

export interface RevokedSession {
  id: string;
  accountId: string;
}

/** PrismaService hoặc client của `$transaction` (cùng delegate `authSession`). */
export type SessionStore = Pick<PrismaService, 'authSession'>;

@Injectable()
export class SessionRevoker {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: RevokedKeyOutbox,
    private readonly events: DomainEventBus,
  ) {}

  /** Chỉ ghi DB (dùng được trong transaction): trả các phiên VỪA bị thu hồi ở lần gọi này. */
  markRevoked(
    store: SessionStore,
    where: Prisma.AuthSessionWhereInput,
    reason: RevokeReason,
    now: Date,
  ): Promise<RevokedSession[]> {
    return store.authSession.updateManyAndReturn({
      where: { ...where, revokedAt: null },
      data: { revokedAt: now, revokeReason: reason },
      select: { id: true, accountId: true },
    });
  }

  /**
   * Gọi SAU khi DB đã commit: chặn ở guard (hạn tính từ lúc này), phát `SessionRevoked`, rồi ghi Redis (lỗi → thử lại
   * nền). Không throw.
   */
  async propagate(sids: readonly string[], reason: RevokeReason): Promise<void> {
    if (sids.length === 0) return;
    this.outbox.enqueue(sids);
    this.events.publish({ type: 'SessionRevoked', sids: [...sids], reason });
    await this.outbox.flush();
  }

  async revoke(sids: readonly string[], reason: RevokeReason, now: Date = new Date()): Promise<RevokedSession[]> {
    if (sids.length === 0) return [];
    const revoked = await this.markRevoked(this.prisma, { id: { in: [...sids] } }, reason, now);
    await this.propagate(sids, reason);
    return revoked;
  }
}

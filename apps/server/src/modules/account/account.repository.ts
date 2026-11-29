// Tra cứu tài khoản (ARCHITECTURE.md mục 5, module account). `passwordHash` bị omit toàn cục; chỉ `findForLogin`
// (dùng bởi AuthService) chọn rõ cột này (DATABASE.md mục 12.2).
import type { AccountRole } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';

export type AccountStatus = 'ACTIVE' | 'BANNED';

export interface AccountRecord {
  id: string;
  username: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
}

export interface AccountWithHash extends AccountRecord {
  passwordHash: string;
}

export const ACCOUNT_RECORD_SELECT = { id: true, username: true, email: true, role: true, status: true } as const;

/** PrismaService hoặc client của `$transaction` (cùng delegate `account`). */
export type AccountStore = Pick<PrismaService, 'account'>;

/** Chuỗi đăng nhập đã trim + lowercase (LoginRequestSchema): có '@' → email, không → username_normalized (A-127). */
export const isEmailLogin = (loginKey: string): boolean => loginKey.includes('@');

@Injectable()
export class AccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  findForLogin(loginKey: string): Promise<AccountWithHash | null> {
    const where = isEmailLogin(loginKey) ? { email: loginKey } : { usernameNormalized: loginKey };
    return this.prisma.account.findUnique({ where, select: { ...ACCOUNT_RECORD_SELECT, passwordHash: true } });
  }

  findById(id: string): Promise<AccountRecord | null> {
    return this.prisma.account.findUnique({ where: { id }, select: ACCOUNT_RECORD_SELECT });
  }

  findByEmail(email: string): Promise<AccountRecord | null> {
    return this.prisma.account.findUnique({ where: { email }, select: ACCOUNT_RECORD_SELECT });
  }

  /** Kiểm trùng trước khi băm (rẻ hơn argon2); unique index vẫn là nơi bảo đảm cuối cùng khi song song. */
  async findTakenField(usernameNormalized: string, email: string): Promise<'USERNAME_TAKEN' | 'EMAIL_TAKEN' | null> {
    const rows = await this.prisma.account.findMany({
      where: { OR: [{ usernameNormalized }, { email }] },
      select: { usernameNormalized: true, email: true },
      take: 2,
    });
    if (rows.some((r) => r.usernameNormalized === usernameNormalized)) return 'USERNAME_TAKEN';
    return rows.length > 0 ? 'EMAIL_TAKEN' : null;
  }

  /**
   * Ghi `last_login_at` chỉ khi `password_hash` vẫn là hash đã verify (đăng nhập, A-182). Gọi trong transaction: UPDATE
   * giữ khoá dòng tới khi commit; dưới Read Committed, nếu đặt lại mật khẩu đang giữ `FOR UPDATE` thì chờ rồi kiểm lại
   * điều kiện trên bản mới nhất. false = mật khẩu đã đổi (hoặc tài khoản không còn).
   */
  async touchLastLoginIfPassword(store: AccountStore, id: string, passwordHash: string, at: Date): Promise<boolean> {
    const { count } = await store.account.updateMany({ where: { id, passwordHash }, data: { lastLoginAt: at } });
    return count === 1;
  }
}

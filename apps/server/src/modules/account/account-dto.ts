// Controller không bao giờ trả thẳng object Prisma: luôn map qua DTO tối thiểu `{ id, username, email, role }`
// (PROTOCOL.md mục 10.3, DATABASE.md mục 12.2; không hash, không sid, không trường nội bộ — TC-P1-AUTH-21).
import type { AccountDto, AccountRole } from '@dw/shared';

export interface AccountIdentity {
  id: string;
  username: string;
  email: string;
  role: AccountRole;
}

export const toAccountDto = (account: AccountIdentity): AccountDto => ({
  id: account.id,
  username: account.username,
  email: account.email,
  role: account.role,
});

// Request Express kèm danh tính đã xác thực. `JwtAuthGuard` (P1-18+) gán `req.auth` sau khi kiểm access token;
// `@RateLimit({ key: 'account' })` đọc `req.auth.accountId`.
import type { AccountRole } from '@dw/shared';
import type { Request } from 'express';

export interface RequestAuth {
  accountId: string;
  sessionId: string; // claim `sid` = auth_sessions.id
  role: AccountRole;
}

export type AppRequest = Request & { auth?: RequestAuth };

// `@CurrentAuth()` trả danh tính đã xác thực của request (do JwtAuthGuard gán). Handler không bao giờ đọc định danh
// từ body/params (PROTOCOL.md mục 11.3).
import type { AccountRole } from '@dw/shared';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { AppError } from '../errors/app-error';
import type { AppRequest } from '../http/app-request';

export interface AuthContext {
  accountId: string;
  /** claim `sid` = auth_sessions.id */
  sid: string;
  role: AccountRole;
}

export function authContextOf(req: AppRequest): AuthContext {
  const auth = req.auth;
  // Thiếu req.auth = route quên @UseGuards(JwtAuthGuard): trả 401 thay vì chạy handler không có danh tính.
  if (auth === undefined) throw new AppError('AUTH_INVALID');
  return { accountId: auth.accountId, sid: auth.sessionId, role: auth.role };
}

export const CurrentAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthContext =>
  authContextOf(ctx.switchToHttp().getRequest<AppRequest>()),
);

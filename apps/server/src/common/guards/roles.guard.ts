// RolesGuard (ARCHITECTURE.md mục 14 "Phân quyền"): chạy sau JwtAuthGuard. Role cho quyết định quan trọng đọc lại
// từ DB, không tin claim có thể cũ tới 15 phút (PROTOCOL.md mục 11.3). Thiếu quyền → 403 FORBIDDEN.
import type { AccountRole } from '@dw/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AppError } from '../errors/app-error';
import type { AppRequest } from '../http/app-request';

export const ROLES_METADATA = Symbol('dw:roles');

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<readonly AccountRole[] | undefined>(ROLES_METADATA, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (roles === undefined || roles.length === 0) return true;
    const req = context.switchToHttp().getRequest<AppRequest>();
    const auth = req.auth;
    if (auth === undefined) throw new AppError('AUTH_INVALID'); // thiếu JwtAuthGuard phía trước
    const account = await this.prisma.account.findUnique({
      where: { id: auth.accountId },
      select: { role: true, status: true },
    });
    if (account === null) throw new AppError('AUTH_INVALID');
    if (account.status === 'BANNED') throw new AppError('ACCOUNT_BANNED');
    if (!roles.includes(account.role)) throw new AppError('FORBIDDEN');
    req.auth = { ...auth, role: account.role };
    return true;
  }
}

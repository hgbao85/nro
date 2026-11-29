// `@Roles('ADMIN', ...)` gắn danh sách role được phép và tự thêm RolesGuard. Đặt `@Roles` PHÍA TRÊN
// `@UseGuards(JwtAuthGuard)` (decorator gần method chạy trước) hoặc đặt JwtAuthGuard ở mức controller,
// để JwtAuthGuard gán `req.auth` trước khi RolesGuard chạy.
import type { AccountRole } from '@dw/shared';
import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ROLES_METADATA, RolesGuard } from './roles.guard';

export const Roles = (...roles: AccountRole[]): MethodDecorator & ClassDecorator =>
  applyDecorators(SetMetadata(ROLES_METADATA, roles), UseGuards(RolesGuard));

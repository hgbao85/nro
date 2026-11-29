// Kiểm header `Origin` (PROTOCOL.md mục 11.5, A-46): lớp chống CSRF thứ hai bên cạnh SameSite=Strict.
// - 'required' (refresh, logout — endpoint đọc cookie): thiếu hoặc không thuộc CORS_ORIGINS → 403 ORIGIN_FORBIDDEN.
// - 'optional' (register, login — chỉ đặt cookie): có Origin lạ → 403; thiếu Origin (bot, supertest) → cho qua.
// Đặt `@CheckOrigin(...)` PHÍA TRÊN `@RateLimit(...)` để rate limit chạy trước (PROTOCOL.md mục 10.5 bước 1).
import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppError } from '../../common/errors/app-error';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';

export type OriginMode = 'required' | 'optional';

export const ORIGIN_MODE_METADATA = Symbol('dw:origin-mode');

export function isOriginAllowed(origin: string | undefined, allowed: readonly string[], mode: OriginMode): boolean {
  if (origin === undefined) return mode === 'optional';
  return allowed.includes(origin);
}

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const mode = this.reflector.getAllAndOverride<OriginMode | undefined>(ORIGIN_MODE_METADATA, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (mode === undefined) return true;
    const origin = context.switchToHttp().getRequest<Request>().headers.origin;
    if (!isOriginAllowed(origin, this.config.CORS_ORIGINS, mode)) throw new AppError('ORIGIN_FORBIDDEN');
    return true;
  }
}

export const CheckOrigin = (mode: OriginMode): MethodDecorator & ClassDecorator =>
  applyDecorators(SetMetadata(ORIGIN_MODE_METADATA, mode), UseGuards(OriginGuard));

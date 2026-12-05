// `POST /api/dev/characters/:id/stats` (D-16, PROTOCOL.md mục 10): đổi HP/KI/EXP của nhân vật để thử HUD và cấp.
// `:id` không phải UUID hoặc body sai/thừa trường → 400 VALIDATION_FAILED; không có quyền → 404 CHARACTER_NOT_FOUND.
import {
  CharacterIdParamsSchema,
  type DevSetStatsRequest,
  DevSetStatsRequestSchema,
  type DevSetStatsResponse,
} from '@dw/shared';
import { Body, Controller, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { AppRequest } from '../../common/http/app-request';
import { clientIp } from '../../common/http/client-ip';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { type AuthContext, CurrentAuth, JwtAuthGuard } from '../auth';
import { DevStatsService } from './dev-stats.service';

@Controller('dev')
@UseGuards(JwtAuthGuard)
export class DevStatsController {
  constructor(private readonly devStats: DevStatsService) {}

  @Post('characters/:id/stats')
  @HttpCode(HttpStatus.OK)
  async setStats(
    @CurrentAuth() auth: AuthContext,
    @Param(new ZodValidationPipe(CharacterIdParamsSchema)) params: { id: string },
    @Body(new ZodValidationPipe(DevSetStatsRequestSchema)) body: DevSetStatsRequest,
    @Req() req: AppRequest,
  ): Promise<DevSetStatsResponse> {
    const meta = { ip: clientIp(req), userAgent: req.get('user-agent') ?? null };
    return { stats: await this.devStats.setStats(auth, params.id, body, meta) };
  }
}

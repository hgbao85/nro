// POST /api/auth/forgot-password và /api/auth/reset-password (PROTOCOL.md mục 10.5, P1-21).
import { ForgotPasswordRequestSchema, type OkResponse, ResetPasswordRequestSchema } from '@dw/shared';
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { z } from 'zod';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { AUTH_RATE_LIMITS } from './auth-rate-limits';
import { PasswordResetService } from './password-reset.service';
import { requestMetaOf } from './request-meta';

type ForgotInput = z.output<typeof ForgotPasswordRequestSchema>;
type ResetInput = z.output<typeof ResetPasswordRequestSchema>;

const OK: OkResponse = { ok: true };

@Controller('auth')
export class PasswordResetController {
  constructor(private readonly resets: PasswordResetService) {}

  /** Luôn `200 { ok: true }` cùng body dù email có tồn tại hay không; việc nặng chạy nền. */
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit(AUTH_RATE_LIMITS.forgotIp, AUTH_RATE_LIMITS.forgotEmail)
  forgot(@Body(new ZodValidationPipe(ForgotPasswordRequestSchema)) body: ForgotInput, @Req() req: Request): OkResponse {
    this.resets.requestReset(body.email, requestMetaOf(req));
    return OK;
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit(AUTH_RATE_LIMITS.reset)
  async reset(
    @Body(new ZodValidationPipe(ResetPasswordRequestSchema)) body: ResetInput,
    @Req() req: Request,
  ): Promise<OkResponse> {
    await this.resets.completeReset(body.token, body.newPassword, requestMetaOf(req));
    return OK;
  }
}

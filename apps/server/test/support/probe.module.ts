// Controller thử chỉ dùng trong integration test hạ tầng (M1 chưa có route nghiệp vụ): validate zod,
// lỗi không lường trước, AppError, rate limit theo env và lưới an toàn `api_ip`. Route nằm dưới /api/probe.
import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { z } from 'zod';
import { AppError } from '../../src/common/errors/app-error';
import { ZodValidationPipe } from '../../src/common/pipes/zod-validation.pipe';
import { RateLimit } from '../../src/common/rate-limit/rate-limit.decorator';
import { MINUTE_MS } from '../../src/common/rate-limit/rate-limit.types';

export const PROBE_SHORT_WINDOW_MS = 1000;
export const PROBE_SHORT_LIMIT = 2;
export const PROBE_INTERNAL_DETAIL = 'C:\\internal\\probe.ts SELECT secret FROM accounts';

const echoSchema = z.object({ name: z.string().min(1).max(20), acceptTerms: z.literal(true) }).strict();
type EchoBody = z.output<typeof echoSchema>;

@Controller('probe')
class ProbeController {
  @Post('echo')
  echo(@Body(new ZodValidationPipe(echoSchema)) body: EchoBody): EchoBody {
    return body;
  }

  @Get('boom')
  boom(): never {
    throw new Error(PROBE_INTERNAL_DETAIL);
  }

  @Get('app-error')
  appError(): never {
    throw new AppError('CHARACTER_NOT_FOUND');
  }

  @Get('limited')
  @RateLimit({ scope: 'auth_login_ip', limit: (c) => c.RL_LOGIN_PER_10MIN_PER_IP, windowMs: 10 * MINUTE_MS, key: 'ip' })
  limited(): { ok: true } {
    return { ok: true };
  }

  @Get('short')
  @RateLimit({ scope: 'probe_short', limit: PROBE_SHORT_LIMIT, windowMs: PROBE_SHORT_WINDOW_MS, key: 'ip' })
  short(): { ok: true } {
    return { ok: true };
  }

  @Get('plain')
  plain(): { ok: true } {
    return { ok: true };
  }
}

@Module({ controllers: [ProbeController] })
export class ProbeModule {}

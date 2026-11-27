// `GET /health` ở đường dẫn gốc (main.ts loại khỏi prefix /api), không auth, không rate limit (D-19):
// 200 khi DB và Redis đều up, 503 `degraded` nếu không.
import type { HealthResponse } from '@dw/shared';
import { Controller, Get, Header, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SkipRateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { HealthService } from './health.service';

@Controller('health')
@SkipRateLimit()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async get(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const body = await this.health.check();
    res.status(body.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return body;
  }
}

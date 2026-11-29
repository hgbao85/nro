// Route công khai, không cần đăng nhập (PROTOCOL.md mục 10.5):
// - `GET /api/public/status`: 60/phút/IP (`RL_STATUS_PER_MIN_PER_IP`, PROTOCOL.md mục 9), `Cache-Control: no-store`;
// - `GET /api/public/terms`: lưới an toàn `api_ip`, `Cache-Control: public, max-age=300`.
import type { PublicStatusResponse, TermsResponse } from '@dw/shared';
import { Controller, Get, Header } from '@nestjs/common';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { MINUTE_MS } from '../../common/rate-limit/rate-limit.types';
import { ServerStatusService } from './server-status.service';

@Controller('public')
export class PublicStatusController {
  constructor(private readonly status: ServerStatusService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  @RateLimit({ scope: 'public_status_ip', limit: (c) => c.RL_STATUS_PER_MIN_PER_IP, windowMs: MINUTE_MS, key: 'ip' })
  getStatus(): Promise<PublicStatusResponse> {
    return this.status.getPublicStatus();
  }

  @Get('terms')
  @Header('Cache-Control', 'public, max-age=300')
  getTerms(): Promise<TermsResponse> {
    return this.status.getTerms();
  }
}

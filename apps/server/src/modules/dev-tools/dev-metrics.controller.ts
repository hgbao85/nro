// `GET /api/dev/metrics` (P1-35, D-19, PROTOCOL.md mục 10.5): số đo game loop, socket, khu, byte WebSocket và tiến
// trình cho demo, QA và `pnpm bots`. Không cần Bearer (header Authorization nếu có thì bị bỏ qua); chỉ tồn tại khi
// DevToolsModule được nạp (NODE_ENV=development và DEV_TOOLS=true), ngược lại 404 NOT_FOUND như mọi đường dẫn lạ. Đi
// qua lưới an toàn `api_ip` (RL_API_PER_MIN_PER_IP/phút, PROTOCOL.md mục 9). `?clients=1` thêm số đo từng socket;
// query sai hoặc thừa khoá → 400 VALIDATION_FAILED. GET không đổi trạng thái (cửa sổ log `metrics` giữ nguyên).
import { type DevMetricsQuery, DevMetricsQuerySchema, type DevMetricsResponse } from '@dw/shared';
import { Controller, Get, Header, Query } from '@nestjs/common';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { MetricsService } from '../world';

@Controller('dev')
export class DevMetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get('metrics')
  @Header('Cache-Control', 'no-store')
  get(@Query(new ZodValidationPipe(DevMetricsQuerySchema)) query: DevMetricsQuery): DevMetricsResponse {
    return this.metrics.devSnapshot(query.clients === '1');
  }
}

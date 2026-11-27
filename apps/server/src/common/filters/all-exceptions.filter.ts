// Filter global cho REST: mọi lỗi → `{ error: { code, message, details? } }` (ARCHITECTURE.md mục 16.4).
import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { sendApiError } from '../http/send-api-error';
import { toApiError } from './to-api-error';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('AllExceptionsFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') return; // gateway Socket.IO có cơ chế lỗi riêng (PROTOCOL.md mục 3.3)
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const mapped = toApiError(exception);
    const where = { method: req.method, route: req.path };
    if (mapped.unexpected) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error({ msg: 'http.unhandled_error', ...where, err });
    } else if (mapped.body.error.code === 'SERVICE_UNAVAILABLE') {
      this.logger.warn({ msg: 'http.service_unavailable', ...where });
    }
    sendApiError(res, mapped);
  }
}

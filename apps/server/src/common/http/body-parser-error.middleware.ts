// Middleware lỗi Express đặt ngay sau body-parser JSON: body > 16 KB → 413 PAYLOAD_TOO_LARGE,
// JSON hỏng → 400 INVALID_JSON (PROTOCOL.md mục 10.2, TC-P1-SEC-06). Lỗi khác đi tiếp tới Nest.
// Body-parser chạy trước middleware access log của nestjs-pino, nên request bị từ chối ở đây được log riêng.
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { API_ERROR_MESSAGE, API_ERROR_STATUS } from '../errors/api-error-code';
import { bodyParserErrorCode } from '../filters/to-api-error';
import { sendApiError } from './send-api-error';

const logger = new Logger('BodyParser');

export function bodyParserErrorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  const code = bodyParserErrorCode(err);
  if (code === null) {
    next(err);
    return;
  }
  const status = API_ERROR_STATUS[code];
  logger.warn({ msg: 'http.body_rejected', method: req.method, route: req.path, status, code });
  sendApiError(res, { status, body: { error: { code, message: API_ERROR_MESSAGE[code] } } });
}

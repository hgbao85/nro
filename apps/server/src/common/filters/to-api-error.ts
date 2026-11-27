// Ánh xạ mọi lỗi → phong bì REST (ARCHITECTURE.md mục 16.4, PROTOCOL.md mục 10.2). Không bao giờ đưa stack, SQL
// hay đường dẫn file vào body (TC-P1-SEC-04).
import { HttpException } from '@nestjs/common';
import { ZodError } from 'zod';
import { API_ERROR_MESSAGE, API_ERROR_STATUS, type ApiErrorCode, type ApiErrorDetails } from '../errors/api-error-code';
import { AppError } from '../errors/app-error';
import { isInfraUnavailableError } from '../errors/infra-errors';
import { validationErrorFromZod } from '../errors/zod-fields';
import type { ApiErrorResponse } from '../http/send-api-error';

export interface MappedApiError extends ApiErrorResponse {
  /** true = lỗi không lường trước: log stack ở mức error. */
  unexpected: boolean;
}

const HTTP_STATUS_TO_CODE: Readonly<Record<number, ApiErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'AUTH_INVALID',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

function build(
  code: ApiErrorCode,
  status: number = API_ERROR_STATUS[code],
  message: string = API_ERROR_MESSAGE[code],
  details?: ApiErrorDetails,
  retryAfterSec?: number,
): MappedApiError {
  const body = details === undefined ? { error: { code, message } } : { error: { code, message, details } };
  const mapped: MappedApiError = { status, body, unexpected: code === 'INTERNAL' };
  if (retryAfterSec !== undefined) mapped.retryAfterSec = retryAfterSec;
  return mapped;
}

/** Lỗi của body-parser (express.json): 413 khi vượt giới hạn, mọi lỗi 4xx khác là JSON hỏng. */
export function bodyParserErrorCode(err: unknown): 'PAYLOAD_TOO_LARGE' | 'INVALID_JSON' | null {
  if (typeof err !== 'object' || err === null) return null;
  const { type, status } = err as { type?: unknown; status?: unknown };
  if (typeof type !== 'string' || typeof status !== 'number') return null;
  if (type === 'entity.too.large' || status === 413) return 'PAYLOAD_TOO_LARGE';
  return status >= 400 && status < 500 ? 'INVALID_JSON' : null;
}

export function toApiError(exception: unknown): MappedApiError {
  if (exception instanceof AppError) {
    return build(exception.code, exception.httpStatus, exception.message, exception.details, exception.retryAfterSec);
  }
  if (exception instanceof ZodError) return toApiError(validationErrorFromZod(exception));
  const parserCode = bodyParserErrorCode(exception);
  if (parserCode !== null) return build(parserCode);
  if (isInfraUnavailableError(exception)) return build('SERVICE_UNAVAILABLE');
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const code = HTTP_STATUS_TO_CODE[status];
    if (code !== undefined) return build(code, status);
    return status >= 500 ? build('INTERNAL') : build('VALIDATION_FAILED', status);
  }
  return build('INTERNAL');
}

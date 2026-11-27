// Lỗi nghiệp vụ duy nhất được throw ở tầng REST (ARCHITECTURE.md mục 16.4).
import { API_ERROR_MESSAGE, API_ERROR_STATUS, type ApiErrorCode, type ApiErrorDetails } from './api-error-code';

export class AppError extends Error {
  readonly httpStatus: number;
  readonly details: ApiErrorDetails | undefined;
  /** Đặt header `Retry-After` (giây) — dùng cho 429 (PROTOCOL.md mục 10.2). */
  readonly retryAfterSec: number | undefined;

  constructor(
    readonly code: ApiErrorCode,
    httpStatus: number = API_ERROR_STATUS[code],
    message: string = API_ERROR_MESSAGE[code],
    details?: ApiErrorDetails,
    retryAfterSec?: number,
  ) {
    super(message);
    this.name = 'AppError';
    this.httpStatus = httpStatus;
    this.details = details;
    this.retryAfterSec = retryAfterSec;
  }

  static rateLimited(retryAfterSec: number, code: 'RATE_LIMITED' | 'TOO_MANY_ATTEMPTS' = 'RATE_LIMITED'): AppError {
    return new AppError(code, API_ERROR_STATUS[code], API_ERROR_MESSAGE[code], undefined, retryAfterSec);
  }

  static serviceUnavailable(): AppError {
    return new AppError('SERVICE_UNAVAILABLE');
  }
}

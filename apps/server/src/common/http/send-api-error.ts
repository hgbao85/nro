// Ghi phong bì lỗi REST `{ error: { code, message, details? } }` (PROTOCOL.md mục 10.1) ra response Express.
import type { Response } from 'express';
import type { ApiErrorBody } from '../errors/api-error-code';

export interface ApiErrorResponse {
  status: number;
  body: ApiErrorBody;
  retryAfterSec?: number;
}

export function sendApiError(res: Response, error: ApiErrorResponse): void {
  if (res.headersSent) return;
  if (error.retryAfterSec !== undefined) res.setHeader('Retry-After', String(error.retryAfterSec));
  res.status(error.status).json(error.body);
}

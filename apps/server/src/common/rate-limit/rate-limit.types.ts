// Luật rate limit REST (PROTOCOL.md mục 9): cửa sổ trượt trên Redis, key `rl:{scope}:{key}`, ngưỡng đọc từ env (D-17).
import type { AppConfig } from '../../infra/config/app-config';
import type { AppRequest } from '../http/app-request';

/** Tên scope theo PROTOCOL.md mục 9, ví dụ `auth_login_ip`, `char_create_acc`, `api_ip`. */
export type RateLimitScope = string;

export type RateLimitKey =
  | 'ip' // IP từ socket TCP (không tin X-Forwarded-For)
  | 'account' // req.auth.accountId — chỉ dùng sau JwtAuthGuard
  | ((req: AppRequest) => string | undefined); // ví dụ sha256(email) cho `auth_forgot_email`; undefined = bỏ qua luật

export interface RateLimitRule {
  scope: RateLimitScope;
  /** Số lượt tối đa trong cửa sổ; hàm đọc từ AppConfig để ngưỡng luôn theo env. */
  limit: number | ((config: AppConfig) => number);
  windowMs: number;
  key: RateLimitKey;
}

export const SCOPE_PATTERN = /^[a-z0-9_]{1,48}$/;
export const RATE_LIMIT_RULES = Symbol('dw:rate-limit-rules');
export const SKIP_RATE_LIMIT = Symbol('dw:skip-rate-limit');

export const MINUTE_MS = 60_000;
export const HOUR_MS = 3_600_000;

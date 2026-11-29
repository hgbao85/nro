// Luật rate limit của route auth (PROTOCOL.md mục 9; ngưỡng đọc từ env, D-17). Logout và me không có luật riêng:
// đi qua lưới an toàn `api_ip` (RL_API_PER_MIN_PER_IP).
import { ForgotPasswordRequestSchema } from '@dw/shared';
import type { AppRequest } from '../../common/http/app-request';
import { HOUR_MS, MINUTE_MS, type RateLimitRule } from '../../common/rate-limit';
import { sha256Hex } from './refresh-token';

/** Khoá theo email đã chuẩn hoá (trim + lowercase) băm SHA-256; body sai → bỏ luật (pipe zod trả 400 sau đó). */
export function forgotEmailRateKey(req: AppRequest): string | undefined {
  const parsed = ForgotPasswordRequestSchema.safeParse(req.body);
  return parsed.success ? sha256Hex(parsed.data.email) : undefined;
}

export const AUTH_RATE_LIMITS = {
  register: {
    scope: 'auth_register_ip',
    limit: (c) => c.RL_REGISTER_PER_HOUR_PER_IP,
    windowMs: HOUR_MS,
    key: 'ip',
  },
  login: {
    scope: 'auth_login_ip',
    limit: (c) => c.RL_LOGIN_PER_10MIN_PER_IP,
    windowMs: 10 * MINUTE_MS,
    key: 'ip',
  },
  refresh: {
    scope: 'auth_refresh_ip',
    limit: (c) => c.RL_REFRESH_PER_MIN_PER_IP,
    windowMs: MINUTE_MS,
    key: 'ip',
  },
  forgotIp: {
    scope: 'auth_forgot_ip',
    limit: (c) => c.RL_FORGOT_PER_HOUR_PER_IP,
    windowMs: HOUR_MS,
    key: 'ip',
  },
  // Đếm cả email không tồn tại, nên giới hạn không làm lộ tài khoản (PROTOCOL.md mục 9).
  forgotEmail: {
    scope: 'auth_forgot_email',
    limit: (c) => c.RL_FORGOT_PER_HOUR_PER_EMAIL,
    windowMs: HOUR_MS,
    key: forgotEmailRateKey,
  },
  reset: {
    scope: 'auth_reset_ip',
    limit: (c) => c.RL_RESET_PER_HOUR_PER_IP,
    windowMs: HOUR_MS,
    key: 'ip',
  },
} as const satisfies Record<string, RateLimitRule>;

// Key Redis `auth:revoked:sid:{sid}` (DATABASE.md mục 10.1): JwtAuthGuard và handshake (M3) từ chối access token
// của phiên đã thu hồi. TTL cố định ACCESS_TOKEN_TTL_SEC + 5 s (905 s mặc định): cận trên thời hạn còn lại của mọi
// access token đã cấp cho `sid`, cộng 5 s bù lệch đồng hồ (PROTOCOL.md mục 10.5).
import type { AppConfig } from '../../infra/config/app-config';

export const REVOKED_SESSION_SKEW_SEC = 5;

export const revokedSessionKey = (sid: string): string => `auth:revoked:sid:${sid}`;

export const revokedSessionTtlSec = (config: Pick<AppConfig, 'ACCESS_TOKEN_TTL_SEC'>): number =>
  config.ACCESS_TOKEN_TTL_SEC + REVOKED_SESSION_SKEW_SEC;

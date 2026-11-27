// Tuỳ chọn ioredis theo ARCHITECTURE.md mục 11.3 (fail-closed, AR-12): không xếp hàng lệnh khi mất kết nối,
// lỗi nhanh, tự kết nối lại với backoff tối đa 5 s. `lazyConnect` để RedisService tự gọi connect() lúc khởi động.
import type { RedisOptions } from 'ioredis';

export const REDIS_CONNECT_TIMEOUT_MS = 2000;

export function buildRedisOptions(): RedisOptions {
  return {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
    retryStrategy: (attempt: number) => Math.min(attempt * 200, 5000),
  };
}

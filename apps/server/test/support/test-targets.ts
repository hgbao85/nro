// Đích DB/Redis của lượt test (D-04, AR-21, DATABASE.md mục 8.6) và hàng rào an toàn:
// từ chối mọi thao tác xoá nếu DB không kết thúc bằng `_test` hoặc Redis không phải DB index 1.
import { DEV_DATABASE_URL_TEST, TEST_REDIS_DB_INDEX, TEST_REDIS_URL } from '../../src/infra/config/dev-defaults';
import { redisDbIndexOf } from '../../src/infra/config/load-config';

export { redisDbIndexOf, TEST_REDIS_DB_INDEX };

export interface TestTargets {
  databaseUrl: string;
  redisUrl: string;
}

/** Env của tiến trình vẫn ghi đè được (ví dụ CI); hàng rào assert* bên dưới chặn đích không phải test. */
export function resolveTestTargets(env: NodeJS.ProcessEnv = process.env): TestTargets {
  return {
    databaseUrl: env.DATABASE_URL_TEST?.trim() || DEV_DATABASE_URL_TEST,
    redisUrl: env.REDIS_URL?.trim() || TEST_REDIS_URL,
  };
}

export function databaseNameOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

export function assertTestDatabaseUrl(url: string): void {
  const name = databaseNameOf(url);
  if (!name.endsWith('_test')) {
    throw new Error(`Từ chối chạy: DB test phải có tên kết thúc bằng "_test" (đang là "${name}").`);
  }
}

export function assertTestRedisUrl(url: string): void {
  const index = redisDbIndexOf(url);
  if (index !== TEST_REDIS_DB_INDEX) {
    throw new Error(`Từ chối chạy: Redis test phải dùng DB index ${TEST_REDIS_DB_INDEX} (đang là ${index}).`);
  }
}

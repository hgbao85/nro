// Prisma Client 6 tự nạp `apps/server/.env` vào process.env nếu file đó có lúc chạy `prisma generate` (đường dẫn được
// ghi cứng vào client sinh ra, không phụ thuộc thư mục làm việc), và nạp ở HAI chỗ: khi `@prisma/client` được require
// lần đầu, và lại trong MỖI `new PrismaClient()` (không dùng driver adapter). Lần nạp còn chạy dotenv-expand lên biến
// đã có, nên giá trị chứa `$` cũng có thể bị đổi.
// Điều đó phá hai quy tắc: `.env` chỉ được nạp từ thư mục làm việc qua loadEnvFileIfPresent (main.ts, seed.ts), và
// lượt test chỉ cấu hình bằng env của tiến trình (AR-21; ví dụ REDIS_URL=/0 của dev lọt vào test).
// Vì vậy:
// - module này require Prisma rồi trả env về ảnh chụp trước đó; phải là import ĐẦU TIÊN của mọi điểm vào:
//   src/main.ts, prisma/seed.ts, test/global-setup.ts và `setupFiles` của hai cấu hình Vitest;
// - mọi chỗ tạo client dùng `withPrismaEnvGuard(() => new PrismaClient(...))`; PrismaService (lớp con) tự gọi
//   snapshotEnv() trước super() và restoreEnv() ngay sau.
import { ENV_BEFORE_PRISMA } from './prisma-env-snapshot';
import '@prisma/client';

export type EnvSnapshot = ReadonlyMap<string, string | undefined>;

/** Ảnh chụp tên + giá trị của env hiện tại. */
export function snapshotEnv(env: NodeJS.ProcessEnv = process.env): EnvSnapshot {
  return new Map(Object.entries(env));
}

/**
 * Đưa `env` về đúng `snapshot`: gỡ biến mới thêm, trả lại giá trị cũ của biến bị ghi đè.
 * Trả về tên các biến đã gỡ hoặc đã trả lại (không bao giờ trả giá trị).
 */
export function restoreEnv(snapshot: EnvSnapshot, env: NodeJS.ProcessEnv = process.env): string[] {
  const changed: string[] = [];
  for (const key of Object.keys(env)) {
    if (snapshot.has(key)) continue;
    Reflect.deleteProperty(env, key);
    changed.push(key);
  }
  for (const [key, value] of snapshot) {
    if (env[key] === value) continue;
    if (value === undefined) Reflect.deleteProperty(env, key);
    else env[key] = value;
    changed.push(key);
  }
  return changed;
}

/** Chạy `construct` (thường là `new PrismaClient(...)`) rồi trả env về như trước, kể cả khi construct ném lỗi. */
export function withPrismaEnvGuard<T>(construct: () => T, env: NodeJS.ProcessEnv = process.env): T {
  const before = snapshotEnv(env);
  try {
    return construct();
  } finally {
    restoreEnv(before, env);
  }
}

export const PRISMA_DOTENV_KEYS_REMOVED: readonly string[] = restoreEnv(ENV_BEFORE_PRISMA);

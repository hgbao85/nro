// Nhận diện lỗi hạ tầng (PostgreSQL/Redis không sẵn sàng) → 503 SERVICE_UNAVAILABLE (AR-12, ARCHITECTURE.md mục 11.3).
import { Prisma } from '@prisma/client';

/**
 * Mã Prisma cho lỗi kết nối/pool: không tới được DB, hết thời gian, kết nối bị đóng, hết pool, không mở được
 * interactive transaction trong `maxWait` (P2028).
 */
const PRISMA_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2028']);

/** Lỗi ioredis khi chưa kết nối (enableOfflineQueue: false) hoặc hết lượt thử lại. */
const REDIS_UNAVAILABLE_PATTERNS = [/enableOfflineQueue/i, /Connection is closed/i, /ECONNREFUSED/, /ETIMEDOUT/];

export function isInfraUnavailableError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientInitializationError) return true;
  if (err instanceof Prisma.PrismaClientKnownRequestError) return PRISMA_UNAVAILABLE_CODES.has(err.code);
  if (err instanceof Prisma.PrismaClientRustPanicError) return true;
  if (!(err instanceof Error)) return false;
  if (err.name === 'MaxRetriesPerRequestError') return true;
  return REDIS_UNAVAILABLE_PATTERNS.some((re) => re.test(err.message));
}

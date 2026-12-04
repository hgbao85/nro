// Giá trị mặc định CHỈ dành cho dev (D-03, D-17; ARCHITECTURE.md mục 15.1).
// `.env.example` dùng đúng các chuỗi này để server chạy được cả khi không có `.env`.
// Production không bao giờ dùng các giá trị này: load-config.ts từ chối nếu trùng.

// PostgreSQL dùng 127.0.0.1 thay vì `localhost` (A-63: compose chỉ bind 127.0.0.1): query engine của Prisma nối lần
// lượt theo thứ tự phân giải, mà Windows 11 trả `::1` trước và giữ lần nối bị từ chối tới `::1` khoảng 2 s, nên mỗi
// kết nối mới của pool chậm thêm ~2 s (QA-P1-07). Redis giữ `localhost` theo D-17: ioredis đi qua net.connect, tự
// thử 127.0.0.1 ngay khi `::1` bị từ chối (autoSelectFamily, mặc định của Node 22).
export const DEV_DATABASE_URL =
  'postgresql://dw:dw_dev_password@127.0.0.1:5432/dragonworld?schema=public&connection_limit=10';
export const DEV_DATABASE_URL_TEST =
  'postgresql://dw:dw_dev_password@127.0.0.1:5432/dragonworld_test?schema=public&connection_limit=10';
export const DEV_REDIS_URL = 'redis://localhost:6379/0';
export const TEST_REDIS_DB_INDEX = 1; // NODE_ENV=test chỉ được dùng Redis DB index này (AR-21)
export const TEST_REDIS_URL = `redis://localhost:6379/${TEST_REDIS_DB_INDEX}`; // NODE_ENV=test (AR-21)
export const DEV_CORS_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173'; // D-06
export const DEV_JWT_ACCESS_SECRET = 'dev-only-jwt-access-secret-0123456789abcdef';
export const DEV_REFRESH_TOKEN_SECRET = 'dev-only-refresh-token-secret-0123456789abcdef';
export const DEV_MAIL_FROM = 'Dragon World <no-reply@dragonworld.local>';
export const DEV_PUBLIC_APP_URL = 'http://localhost:5173';
export const DEV_MIN_CLIENT_VERSION = '0.1.0';
export const SECRET_MIN_LEN = 32; // AR-20

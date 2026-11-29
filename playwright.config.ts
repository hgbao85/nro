// Playwright E2E (D-04, ROADMAP P1-52, ARCHITECTURE.md mục 15.2): `webServer` tự bật server NestJS ở :3001 trên DB
// dragonworld_test + Redis /1 và client Vite ở :CLIENT_PORT (mặc định 5180) với proxy /api, /socket.io trỏ tới 3001;
// `globalSetup` reset dữ liệu test bằng resetTestData() (DATABASE.md mục 8.6).
// Chạy trên trình duyệt có sẵn của máy thay cho Chromium của Playwright: DW_E2E_CHANNEL=msedge (hoặc chrome).
import { createRequire } from 'node:module';
import { defineConfig, devices } from '@playwright/test';

// Code server là CommonJS: từ file ESM này, import có tên không thấy export của nó, nên nạp qua require của Playwright.
const loadServerModule = createRequire(import.meta.url);
const { assertTestDatabaseUrl, assertTestRedisUrl, resolveTestTargets } = loadServerModule(
  './apps/server/test/support/test-targets',
) as typeof import('./apps/server/test/support/test-targets');

const SERVER_PORT = 3001;
const CLIENT_PORT = Number(process.env.CLIENT_PORT ?? 5180);
const CLIENT_URL = `http://localhost:${CLIENT_PORT}`; // = PUBLIC_APP_URL: link đặt lại mật khẩu trỏ về đây
const CLIENT_URL_IPV4 = `http://127.0.0.1:${CLIENT_PORT}`; // origin thứ hai cho kiểm thử "2 trình duyệt" (D-06)
const IS_CI = process.env.CI !== undefined && process.env.CI !== '' && process.env.CI !== 'false';

// Cùng đích với globalSetup; từ chối bật server nếu DB không phải *_test hoặc Redis không phải DB 1 (AR-21).
const targets = resolveTestTargets();
assertTestDatabaseUrl(targets.databaseUrl);
assertTestRedisUrl(targets.redisUrl);

// Mọi request qua proxy Vite có IP 127.0.0.1 nên ngưỡng theo IP tính chung cho cả lượt (ARCHITECTURE.md mục 15.4,
// R1-10). Khoá theo tài khoản và giới hạn nhân vật giữ đúng mặc định vì spec kiểm chính các ngưỡng đó.
const SERVER_ENV: Record<string, string> = {
  NODE_ENV: 'development',
  PORT: String(SERVER_PORT),
  DATABASE_URL: targets.databaseUrl,
  REDIS_URL: targets.redisUrl,
  CORS_ORIGINS: `${CLIENT_URL},${CLIENT_URL_IPV4}`,
  PUBLIC_APP_URL: CLIENT_URL,
  DEV_TOOLS: 'true',
  MAINTENANCE_MODE: 'false',
  COOKIE_SECURE: 'false',
  MAX_CHARACTERS_PER_ACCOUNT: '3',
  LOGIN_MAX_FAILS: '5',
  LOGIN_FAIL_WINDOW_MIN: '15',
  LOGIN_LOCK_MIN: '15',
  RL_REGISTER_PER_HOUR_PER_IP: '1000',
  RL_LOGIN_PER_10MIN_PER_IP: '1000',
  RL_REFRESH_PER_MIN_PER_IP: '1000',
  RL_FORGOT_PER_HOUR_PER_EMAIL: '20',
  RL_FORGOT_PER_HOUR_PER_IP: '1000',
  RL_RESET_PER_HOUR_PER_IP: '1000',
  RL_CHAR_CREATE_PER_HOUR: '100',
  RL_CHAR_DELETE_PER_HOUR: '100',
  RL_STATUS_PER_MIN_PER_IP: '1000',
  RL_API_PER_MIN_PER_IP: '10000',
  RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT: '100',
  RL_SOCKET_CONNECT_PER_MIN_PER_IP: '1000',
  LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn',
};

const SYSTEM_CHANNELS = ['chrome', 'chrome-beta', 'chrome-dev', 'msedge', 'msedge-beta', 'msedge-dev'];

/** DW_E2E_CHANNEL: project `chromium` chạy trên Chrome/Edge cài sẵn (không cần tải trình duyệt của Playwright). */
function chromiumChannel(): string | undefined {
  const raw = process.env.DW_E2E_CHANNEL?.trim();
  if (raw === undefined || raw === '') return undefined;
  if (!SYSTEM_CHANNELS.includes(raw)) {
    throw new Error(`DW_E2E_CHANNEL="${raw}" không hợp lệ; dùng một trong: ${SYSTEM_CHANNELS.join(', ')}`);
  }
  return raw;
}

const channel = chromiumChannel();

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: IS_CI,
  retries: 0, // NT1-05: 3 lượt liên tiếp phải xanh thật, không che lỗi chập chờn bằng chạy lại
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: CLIENT_URL,
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...(channel !== undefined ? { channel } : {}) } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      name: 'server',
      // Build không qua `prisma generate` (Prisma Client đã sinh ở pnpm install/test:int; generate lại trên Windows
      // dễ lỗi EPERM khi engine đang bị tiến trình khác giữ) rồi chạy bản build, không watch.
      command:
        'pnpm build:shared && pnpm --filter @dw/server exec tsc -p tsconfig.build.json && pnpm --filter @dw/server start',
      url: `http://127.0.0.1:${SERVER_PORT}/health`,
      env: SERVER_ENV,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      name: 'client',
      // Bản build của client phục vụ bằng `vite preview`, không phải Vite dev (A-176): mỗi lần mở trang chỉ vài file
      // thay cho vài trăm module ES, nên tải trang ổn định khi nhiều worker chạy song song trên máy bận. Build vào
      // apps/client/dist/e2e (đã nằm trong ignore) với NODE_ENV=development để giữ import.meta.env.DEV như lúc dev
      // (D-18). `vite preview` dùng lại host 127.0.0.1 và proxy /api, /socket.io của mục server trong vite.config.ts;
      // đích proxy đọc PORT (ARCHITECTURE.md mục 15.4).
      command:
        'pnpm --filter @dw/client exec vite build --outDir dist/e2e --emptyOutDir && ' +
        `pnpm --filter @dw/client exec vite preview --outDir dist/e2e --port ${CLIENT_PORT} --strictPort`,
      env: { NODE_ENV: 'development', CLIENT_PORT: String(CLIENT_PORT), PORT: String(SERVER_PORT) },
      url: CLIENT_URL_IPV4, // chỉ nghe 127.0.0.1 (ARCHITECTURE.md mục 15.4)
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});

// Playwright E2E (D-04, ROADMAP P1-52, ARCHITECTURE.md mục 15.2): `webServer` tự bật server NestJS ở
// :DW_E2E_SERVER_PORT (mặc định 3001) trên DB dragonworld_test + Redis /1 và client Vite ở :CLIENT_PORT (mặc định 5180)
// với proxy /api, /socket.io trỏ tới cổng server đó; `globalSetup` reset dữ liệu test bằng resetTestData()
// (DATABASE.md mục 8.6). Hai cổng chỉ đọc từ env của tiến trình (không đọc apps/server/.env), để lượt e2e thứ hai
// (bản clone khác, ROADMAP R1-09) đổi cổng được; DB test và Redis của lượt đó phải là đích riêng (ARCHITECTURE.md
// mục 15.3): resetTestData() của lượt này xoá sạch DB test và Redis /1 mà lượt kia đang dùng.
// Chạy trên trình duyệt có sẵn của máy thay cho Chromium của Playwright: DW_E2E_CHANNEL=msedge (hoặc chrome).
// Gate và đo hiệu năng (QA-P1-12): file này là cấu hình gốc của gate hành vi gồm ba project chromium, firefox, webkit,
// chỉ kiểm hành vi; test tag `@perf` không chạy ở đây (`grepInvert`). `pnpm test:playwright` dùng thẳng file này; gate
// `pnpm test:e2e` (NT1-05) dùng playwright.gate.config.ts = file này + WebKit chạy sau Chromium và Firefox (A-383). Test tag `@sla` chạy ở gate với giới hạn chống
// treo và ở `pnpm test:perf` (playwright.perf.config.ts, project `perf`) với đúng ngưỡng SLA (e2e/support/sla.ts).
// Hạn chờ và hạn test tính cho máy bận 100 % CPU (Chromium/WebKit headless dựng hình bằng phần mềm, fps 9–18).
import { createRequire } from 'node:module';
import { defineConfig, devices, type Project } from '@playwright/test';

// Code server là CommonJS: từ file ESM này, import có tên không thấy export của nó, nên nạp qua require của Playwright.
const loadServerModule = createRequire(import.meta.url);
const { assertTestDatabaseUrl, assertTestRedisUrl, resolveTestTargets } = loadServerModule(
  './apps/server/test/support/test-targets',
) as typeof import('./apps/server/test/support/test-targets');

/**
 * Cổng lấy từ env của tiến trình; rỗng hoặc chỉ có khoảng trắng nghĩa là mặc định, cổng sai thì dừng với thông báo
 * nêu tên biến (cùng quy tắc với apps/client/config/dev-server-env.ts).
 */
function portFromEnv(name: string, fallback: number): number {
  const value = process.env[name]?.trim();
  if (value === undefined || value === '') return fallback;
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65_535) {
    throw new Error(`${name}="${value}" không phải cổng hợp lệ (1–65535). Sửa trong env của shell trước khi chạy e2e.`);
  }
  return port;
}

const SERVER_PORT = portFromEnv('DW_E2E_SERVER_PORT', 3001);
const CLIENT_PORT = portFromEnv('CLIENT_PORT', 5180);
if (SERVER_PORT === CLIENT_PORT) {
  throw new Error(
    `DW_E2E_SERVER_PORT và CLIENT_PORT đang trùng nhau (${SERVER_PORT}); server và client e2e cần hai cổng khác nhau.`,
  );
}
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
  // Heartbeat engine.io nới cho trình duyệt headless bị bỏ đói CPU (QA-P1-12, A-349): trang dựng hình bằng phần mềm có
  // lúc không trả pong trong 5 s mặc định và bị server ngắt giữa test. Không spec nào kiểm phát hiện mất mạng im lặng:
  // ws-control cắt bằng cách đóng socket (server thấy `transport close` ngay).
  SOCKET_PING_INTERVAL_MS: '10000',
  SOCKET_PING_TIMEOUT_MS: '20000',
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

/** Thiết bị của project chromium (gate) và perf: Chrome desktop, hoặc trình duyệt cài sẵn theo DW_E2E_CHANNEL. */
export const CHROMIUM_USE: NonNullable<Project['use']> = {
  ...devices['Desktop Chrome'],
  ...(channel !== undefined ? { channel } : {}),
};

/**
 * Trình duyệt của project perf (A-353): Chromium bản đầy đủ ở chế độ headless mới (`channel: 'chromium'`), dựng hình
 * WebGL bằng GPU thật như trên desktop; bản headless mặc định của Playwright (chromium-headless-shell) dựng bằng
 * SwiftShader trên CPU, nên FPS của D-01 (NT1-23) chỉ đo đúng ở đây. DW_E2E_CHANNEL vẫn được ưu tiên.
 */
export const PERF_CHROMIUM_USE: NonNullable<Project['use']> = {
  ...devices['Desktop Chrome'],
  channel: channel ?? 'chromium',
};

/** Test chỉ để đo hiệu năng: không thuộc gate (support/sla.ts). */
const PERF_ONLY = /@perf/;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  // Hai worker: mỗi worker có thể giữ 2–3 trang đang chơi game (dựng hình bằng phần mềm); 4 worker mặc định trên máy
  // dev 4 nhân 8 luồng làm CPU kẹt 100 % (QA-P1-12). Ghi đè bằng `--workers=N`.
  workers: 2,
  forbidOnly: IS_CI,
  retries: 0, // NT1-05: 3 lượt liên tiếp phải xanh thật, không che lỗi chập chờn bằng chạy lại
  timeout: 120_000,
  // Hạn mặc định của expect là giới hạn chống treo: trên máy bị bỏ đói CPU một bước có REST (về chọn nhân vật, đăng
  // xuất) có lúc mất 10–30 s (QA-P1-12, A-349).
  expect: { timeout: 60_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: CLIENT_URL,
    locale: 'vi-VN',
    // Trace không chụp màn hình liên tục và không chụp DOM mỗi thao tác: trang dựng hình bằng phần mềm đã chiếm gần hết
    // CPU (QA-P1-12); khi lỗi vẫn có `error-context.md` (cây trợ năng), ảnh lỗi, network và nguồn.
    trace: { mode: 'retain-on-failure', screenshots: false, snapshots: false },
    screenshot: 'only-on-failure',
    // Thao tác chờ phần tử hiện, bật và đứng yên qua hai frame: trang bị bỏ đói CPU có lúc vài giây mới có một frame.
    actionTimeout: 60_000,
    navigationTimeout: 90_000,
  },
  projects: [
    { name: 'chromium', grepInvert: PERF_ONLY, use: CHROMIUM_USE },
    { name: 'firefox', grepInvert: PERF_ONLY, use: { ...devices['Desktop Firefox'] } },
    // WebKit của Playwright trên Windows dựng hình bằng phần mềm; DPR 2 của `Desktop Safari` nhân bốn số điểm ảnh phải vẽ
    // và làm trang thiếu frame khi máy bận (thao tác chờ "đứng yên qua hai frame" quá hạn). Gate dùng DPR 1 như hai
    // project kia; nhánh DPR > 1 chạy ở system-notice-layout (Pixel 7) và unit `viewport.spec.ts` (A-350).
    // Một worker (A-383): WebKit khởi động tiến trình con cùng lúc với một trình duyệt khác thì trên máy dev có lúc tiến
    // trình trang chết ngay khi tạo (newPage ném "Target page, context or browser has been closed" trước thân test).
    // Gate (`pnpm test:e2e`) dùng playwright.gate.config.ts: WebKit chạy sau Chromium và Firefox.
    {
      name: 'webkit',
      grepInvert: PERF_ONLY,
      workers: 1,
      use: { ...devices['Desktop Safari'], deviceScaleFactor: 1 },
    },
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
      timeout: 300_000,
    },
    {
      name: 'client',
      // Bản build của client phục vụ bằng `vite preview`, không phải Vite dev (A-176): mỗi lần mở trang chỉ vài file
      // thay cho vài trăm module ES, nên tải trang ổn định khi nhiều worker chạy song song trên máy bận. Build vào
      // apps/client/dist/e2e (đã nằm trong ignore) với NODE_ENV=development để giữ import.meta.env.DEV như lúc dev
      // (D-18). `vite preview` dùng lại host 127.0.0.1 và proxy /api, /socket.io của mục server trong vite.config.ts;
      // đích proxy đọc PORT, ở đây là cổng server e2e (ARCHITECTURE.md mục 15.4). Env của tiến trình thắng
      // apps/server/.env nên PORT, CLIENT_PORT trong file đó không kéo client e2e về cổng dev.
      command:
        'pnpm --filter @dw/client exec vite build --outDir dist/e2e --emptyOutDir && ' +
        `pnpm --filter @dw/client exec vite preview --outDir dist/e2e --port ${CLIENT_PORT} --strictPort`,
      env: { NODE_ENV: 'development', CLIENT_PORT: String(CLIENT_PORT), PORT: String(SERVER_PORT) },
      url: CLIENT_URL_IPV4, // chỉ nghe 127.0.0.1 (ARCHITECTURE.md mục 15.4)
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});

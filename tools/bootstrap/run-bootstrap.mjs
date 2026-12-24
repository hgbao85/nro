// Quy trình `pnpm bootstrap` (P1-04; D-03, D-33; ARCHITECTURE.md mục 15.2; DATABASE.md mục 8.1):
//   1. tạo apps/server/.env từ .env.example nếu chưa có; .env đã có thì chỉ điền SEED_ADMIN_PASSWORD,
//      SEED_BOT_PASSWORD đang trống hoặc thiếu, không đổi giá trị nào đã có (QA-P1-06, ./env-file.mjs),
//   2. build @dw/shared, 3. chờ PostgreSQL ≤ 60 s, 4. prisma migrate deploy, 5. `db:seed` của @dw/server: chỉ chạy
//      `prisma generate` khi Prisma Client cũ hoặc chưa có (QA-P1-17, tools/prisma-generate), rồi prisma db seed.
// Chạy lại nhiều lần vẫn an toàn: lần sau không còn khoá trống nên .env giữ nguyên từng byte, migrate deploy không
// làm gì khi đã cập nhật, seed idempotent.
// Không bao giờ chạy `prisma migrate reset` / `pnpm db:reset`.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeEndpoint, parseDatabaseUrl, resolveDatabaseUrl } from './database-url.mjs';
import { describeDevUrls } from './dev-ports.mjs';
import { SEED_SECRET_KEYS, ensureEnvFile, generateSecret, parseEnvText } from './env-file.mjs';
import { describeEnvResult } from './env-report.mjs';
import { BootstrapError } from './errors.mjs';
import { runCommand as defaultRunCommand } from './run-command.mjs';
import { makeSecretFilter } from './secret-filter.mjs';
import { waitForPostgres as defaultWaitForPostgres } from './wait-for-postgres.mjs';

export const DEFAULT_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const DB_WAIT_TOTAL_MS = 60_000;
export const DB_WAIT_INTERVAL_MS = 1_000;
const TOTAL_STEPS = 5;

export const COMMANDS = {
  buildShared: 'pnpm --filter @dw/shared build',
  migrateDeploy: 'pnpm --filter @dw/server db:deploy',
  seed: 'pnpm --filter @dw/server db:seed',
};

const DOCKER_HINT =
  'Chưa bật Docker? Mở Docker Desktop, chạy docker compose up -d, đợi postgres "healthy" (docker compose ps) ' +
  'rồi chạy lại pnpm bootstrap.';

// Bước seed chỉ chạy `prisma generate` khi Prisma Client cũ hoặc chưa có (QA-P1-17); khi phải generate, server đang
// chạy giữ file engine của Prisma nên lỗi EPERM/EBUSY (Windows).
export const SEED_HINT =
  'Xem lỗi phía trên, sửa rồi chạy lại pnpm bootstrap (seed chạy lại nhiều lần không nhân đôi dữ liệu). ' +
  'Nếu lỗi là EPERM hoặc EBUSY ở file query_engine của Prisma: server đang chạy (pnpm dev) giữ file engine; ' +
  'dừng pnpm dev (Ctrl+C) rồi chạy lại pnpm bootstrap.';

/**
 * @typedef {{
 *   rootDir: string,
 *   log: (line: string) => void,
 *   runCommand: (command: string, options: { cwd: string, env?: Record<string, string | undefined> }) => Promise<{ code: number, error?: Error }>,
 *   waitForPostgres: typeof defaultWaitForPostgres,
 *   makeSecret: () => string,
 *   processEnv: Record<string, string | undefined>,
 * }} BootstrapDeps
 */

/** @param {BootstrapDeps} deps */
export async function runBootstrap(deps) {
  const { rootDir, log } = deps;
  const serverDir = join(rootDir, 'apps', 'server');
  const envPath = join(serverDir, '.env');
  const step = (index, text) => log(`[${index}/${TOTAL_STEPS}] ${text}`);

  step(1, 'Chuẩn bị apps/server/.env');
  // Biến môi trường của tiến trình thắng .env: khoá đã đặt ở đó thì không điền vào file (./env-file.mjs).
  const fromProcessEnv = SEED_SECRET_KEYS.filter((key) => (deps.processEnv[key] ?? '').trim() !== '');
  const envResult = await ensureEnvFile({
    examplePath: join(serverDir, '.env.example'),
    envPath,
    makeSecret: deps.makeSecret,
    skipKeys: fromProcessEnv,
  });
  for (const line of describeEnvResult(envResult, fromProcessEnv)) log(`      ${line}`);

  step(2, 'Build @dw/shared');
  await runOrThrow(deps, COMMANDS.buildShared, {
    message: 'Build @dw/shared thất bại.',
    hint: 'Xem lỗi TypeScript phía trên; nếu thiếu package thì chạy pnpm install rồi thử lại.',
  });

  const fileVars = parseEnvText(await readFile(envPath, 'utf8'));
  const database = resolveDatabaseUrl(fileVars, deps.processEnv);
  const target = parseDatabaseUrl(database.url);
  const endpoint = describeEndpoint(target);
  step(3, `Chờ PostgreSQL ở ${endpoint} (tối đa ${DB_WAIT_TOTAL_MS / 1000} giây)`);
  if (database.source === 'default') log('      apps/server/.env không có DATABASE_URL: dùng giá trị mặc định dev.');
  const waited = await deps.waitForPostgres(target, {
    totalMs: DB_WAIT_TOTAL_MS,
    intervalMs: DB_WAIT_INTERVAL_MS,
    onRetry: (attempt) => {
      if (attempt === 1 || attempt % 10 === 0) log(`      PostgreSQL chưa sẵn sàng, đang thử lại (lần ${attempt})...`);
    },
  });
  if (!waited.ok) {
    throw new BootstrapError(
      `Không kết nối được PostgreSQL ở ${endpoint} sau ${DB_WAIT_TOTAL_MS / 1000} giây (lý do cuối: ${waited.reason}).`,
      DOCKER_HINT,
    );
  }
  log('      PostgreSQL đã sẵn sàng.');

  // Prisma tự đọc apps/server/.env; chỉ truyền DATABASE_URL khi cả môi trường lẫn .env đều không có.
  const childEnv = database.source === 'default' ? { ...deps.processEnv, DATABASE_URL: database.url } : deps.processEnv;

  step(4, 'Áp dụng migration (prisma migrate deploy)');
  await runOrThrow(deps, COMMANDS.migrateDeploy, {
    env: childEnv,
    message: 'prisma migrate deploy thất bại.',
    hint:
      'Xem lỗi Prisma phía trên và kiểm tra DATABASE_URL trong apps/server/.env. Nếu DB dev lệch migration ' +
      '(migration cũ đã bị sửa), tự chạy pnpm db:reset: lệnh này XOÁ SẠCH dữ liệu dev.',
  });

  step(5, 'Seed dữ liệu (prisma db seed)');
  await runOrThrow(deps, COMMANDS.seed, {
    env: childEnv,
    message: 'Seed thất bại.',
    hint: SEED_HINT,
  });

  for (const line of describeDevUrls(deps.processEnv, fileVars)) log(line);
}

/**
 * Điểm vào CLI. Trả mã thoát: 0 khi thành công, 1 khi lỗi.
 * @param {Partial<BootstrapDeps> & { logError?: (line: string) => void }} [overrides]
 */
export async function main(overrides = {}) {
  const rootDir = overrides.rootDir ?? DEFAULT_ROOT;
  const log = overrides.log ?? ((line) => console.log(line));
  const logError = overrides.logError ?? ((line) => console.error(line));
  try {
    log('Dragon World: pnpm bootstrap');
    const isAcceptable = await makeSecretFilter(join(rootDir, 'docs', 'LEGAL.md'));
    await runBootstrap({
      rootDir,
      log,
      runCommand: overrides.runCommand ?? defaultRunCommand,
      waitForPostgres: overrides.waitForPostgres ?? defaultWaitForPostgres,
      makeSecret: overrides.makeSecret ?? (() => generateSecret(isAcceptable)),
      processEnv: overrides.processEnv ?? process.env,
    });
    return 0;
  } catch (error) {
    if (error instanceof BootstrapError) {
      logError(`LỖI: ${error.message}`);
      logError(`Gợi ý: ${error.hint}`);
    } else {
      logError(`LỖI không mong đợi: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    }
    return 1;
  }
}

async function runOrThrow(deps, command, { env, message, hint }) {
  deps.log(`      > ${command}`);
  const result = await deps.runCommand(command, { cwd: deps.rootDir, ...(env ? { env } : {}) });
  if (result.error) {
    throw new BootstrapError(
      `${message} Không chạy được lệnh (${result.error.message}).`,
      'Kiểm tra pnpm 9.15 đã cài (corepack enable hoặc cài pnpm) và có trong PATH.',
    );
  }
  if (result.code !== 0) throw new BootstrapError(`${message} (mã thoát ${result.code})`, hint);
}

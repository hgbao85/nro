// Kiểm trước khi chạy tải (P1-53): server sống (`GET /health` 200, chờ tối đa 30 s), endpoint metrics dev có mặt (404 =
// chưa bật DEV_TOOLS ở NODE_ENV=development), phiên bản client cho handshake, số bot không vượt số tài khoản đã seed, số
// kết nối socket của lượt (bot + trình quan sát) không vượt RL_SOCKET_CONNECT_PER_MIN_PER_IP (chỉ cảnh báo, D-28).
// Vì sao phải chờ: `pnpm bots` chạy `pnpm build:shared` trước, ghi lại `packages/shared/dist`; server của `pnpm dev`
// theo dõi thư mục đó (`node --watch-path`) nên tự khởi động lại một lần đúng lúc preflight gọi tới.
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { RestError, type RestClient } from './rest-client';
import { SetupError } from './setup-error';

export interface PreflightResult {
  serverVersion: string;
  warnings: string[];
}

/** `version` của apps/client/package.json: client gửi giá trị này ở handshake (PROTOCOL.md mục 2.1). */
export function readClientVersion(rootDir: string): string {
  const file = path.join(rootDir, 'apps', 'client', 'package.json');
  const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const version = typeof parsed === 'object' && parsed !== null && 'version' in parsed ? parsed.version : undefined;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new SetupError(`${file}: "version" phải có dạng x.y.z.`);
  }
  return version;
}

export interface PreflightPlan {
  count: number;
  seedBotCount: number;
  /** Số lần kết nối socket của lượt: số bot + 1 khi có trình quan sát. */
  socketConnects: number;
  socketConnectPerMinPerIp: number;
}

export const READY_WAIT_MS = 30_000;
export const READY_POLL_MS = 500;

/** Cách chờ server sẵn sàng; test truyền `sleep`/`now` giả. */
export interface ReadyWait {
  timeoutMs: number;
  intervalMs: number;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  /** Ctrl+C: thôi thử lại. */
  signal?: AbortSignal;
}

const DEFAULT_READY_WAIT: ReadyWait = {
  timeoutMs: READY_WAIT_MS,
  intervalMs: READY_POLL_MS,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => performance.now(),
};

/** Lỗi lúc server đang khởi động lại: không kết nối được (fetch failed, hết hạn chờ) hoặc 5xx. */
const isTransient = (error: unknown): boolean => !(error instanceof RestError) || error.status >= 500;

/** Gọi `call` tới khi thành công; lỗi tạm thời thì thử lại mỗi `intervalMs` tới `deadline`, lỗi khác ném ngay. */
async function untilReady<T>(call: () => Promise<T>, deadline: number, wait: ReadyWait): Promise<T> {
  for (;;) {
    try {
      return await call();
    } catch (error) {
      if (!isTransient(error) || wait.signal?.aborted === true || wait.now() + wait.intervalMs > deadline) throw error;
      await wait.sleep(wait.intervalMs);
    }
  }
}

export async function preflight(
  rest: RestClient,
  plan: PreflightPlan,
  waitOptions: Partial<ReadyWait> = {},
): Promise<PreflightResult> {
  const { count, seedBotCount } = plan;
  const wait: ReadyWait = { ...DEFAULT_READY_WAIT, ...waitOptions };
  const deadline = wait.now() + wait.timeoutMs;
  let serverVersion: string;
  try {
    serverVersion = await untilReady(() => rest.health(), deadline, wait);
  } catch (error) {
    const why = error instanceof RestError ? error.message : String(error);
    const waited = isTransient(error) ? `; đã chờ ${Math.round(wait.timeoutMs / 1000)} s` : '';
    throw new SetupError(
      `Server ở ${rest.baseUrl} chưa sẵn sàng (${why}${waited}). Chạy \`docker compose up -d\` và \`pnpm dev\` với ` +
        "DEV_TOOLS=true (PowerShell: $env:DEV_TOOLS='true'; $env:RL_LOGIN_PER_10MIN_PER_IP='1000'; pnpm dev).",
    );
  }
  try {
    await untilReady(() => rest.devMetrics(false), deadline, wait);
  } catch (error) {
    if (error instanceof RestError && error.status === 404) {
      throw new SetupError(
        'GET /api/dev/metrics trả 404: server chưa bật công cụ dev. Đặt DEV_TOOLS=true (cùng NODE_ENV=development) ' +
          'rồi khởi động lại server.',
      );
    }
    throw new SetupError(`GET /api/dev/metrics lỗi: ${error instanceof Error ? error.message : String(error)}.`);
  }
  const warnings: string[] = [];
  if (count > seedBotCount) {
    warnings.push(
      `--count ${count} lớn hơn SEED_BOT_COUNT=${seedBotCount}: nếu chưa seed đủ, tăng SEED_BOT_COUNT rồi chạy lại ` +
        '`pnpm seed:bots`.',
    );
  }
  if (plan.socketConnects > plan.socketConnectPerMinPerIp) {
    warnings.push(
      `Lượt này mở ${plan.socketConnects} kết nối socket, hơn RL_SOCKET_CONNECT_PER_MIN_PER_IP=` +
        `${plan.socketConnectPerMinPerIp} (mỗi 60 s mỗi IP): đặt RL_SOCKET_CONNECT_PER_MIN_PER_IP ≥ ${count + 2} ` +
        '(env của server hoặc apps/server/.env) rồi khởi động lại server.',
    );
  }
  return { serverVersion, warnings };
}

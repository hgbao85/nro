// Biến môi trường của `pnpm bots`, đọc cùng thứ tự với server và Vite dev (apps/client/config/dev-server-env.ts):
// biến của tiến trình (kể cả rỗng) > `apps/server/.env` > mặc định dev; rỗng hoặc chỉ có khoảng trắng = mặc định.
// Chỉ đọc file, không ghi vào process.env. Thông báo lỗi chỉ nêu TÊN biến, không bao giờ in giá trị (mật khẩu bot).
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { PASSWORD_MAX_LEN, PASSWORD_MIN_LEN } from '@dw/shared';

export const DEFAULT_SERVER_PORT = 3000;
export const DEFAULT_CLIENT_PORT = 5173;
/** Cùng giá trị mặc định dev của server (`DEV_CORS_ORIGINS`, D-06). */
export const DEFAULT_CORS_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173';
export const DEFAULT_SEED_BOT_COUNT = 20;
/** Cùng giá trị mặc định của server (`RL_SOCKET_CONNECT_PER_MIN_PER_IP`, D-28): lần kết nối socket mỗi 60 s mỗi IP. */
export const DEFAULT_SOCKET_CONNECT_PER_MIN_PER_IP = 60;
/** Trình duyệt cài sẵn được phép cho trình duyệt quan sát (cùng danh sách với playwright.config.ts). */
export const SYSTEM_CHANNELS = ['chrome', 'chrome-beta', 'chrome-dev', 'msedge', 'msedge-beta', 'msedge-dev'] as const;

type EnvSource = Readonly<Record<string, string | undefined>>;

export interface LoadEnv {
  /** `SEED_BOT_PASSWORD`: mật khẩu chung của bot và tài khoản quan sát. KHÔNG in, không ghi vào báo cáo. */
  botPassword: string;
  serverPort: number;
  clientPort: number;
  corsOrigins: string[];
  seedBotCount: number;
  /** `RL_SOCKET_CONNECT_PER_MIN_PER_IP` như server đọc (chỉ để cảnh báo trước khi chạy; server có thể chạy với env khác). */
  socketConnectPerMinPerIp: number;
  /** `DW_E2E_CHANNEL` (Chrome/Edge cài sẵn); null = Chromium bản đầy đủ của Playwright. */
  channel: string | null;
  serverUrl: string | null;
  clientUrl: string | null;
}

/** Lỗi cấu hình env: thông báo nêu tên biến và cách sửa, không có giá trị. */
export class LoadEnvError extends Error {
  override readonly name = 'LoadEnvError';
}

/** Nội dung `apps/server/.env` dạng khoá → giá trị; file không tồn tại thì trả {}. */
export function readServerEnvFile(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  return parseEnv(readFileSync(file, 'utf8')) as Record<string, string>;
}

function pick(name: string, processEnv: EnvSource, fileEnv: EnvSource): string | undefined {
  const raw = Object.hasOwn(processEnv, name) ? processEnv[name] : fileEnv[name];
  const value = raw?.trim();
  return value === undefined || value === '' ? undefined : value;
}

function toInt(name: string, value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < min || n > max) {
    throw new LoadEnvError(`${name} phải là số nguyên ${min}–${max}. Sửa trong apps/server/.env hoặc env của shell.`);
  }
  return n;
}

function toUrl(name: string, value: string | undefined): string | null {
  if (value === undefined) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.origin;
  } catch {
    // rơi xuống lỗi chung bên dưới
  }
  throw new LoadEnvError(`${name} phải là URL http hoặc https.`);
}

function toChannel(value: string | undefined): string | null {
  if (value === undefined) return null;
  if (!(SYSTEM_CHANNELS as readonly string[]).includes(value)) {
    throw new LoadEnvError(`DW_E2E_CHANNEL không hợp lệ; dùng một trong: ${SYSTEM_CHANNELS.join(', ')}.`);
  }
  return value;
}

function toPassword(value: string | undefined): string {
  if (value === undefined) {
    throw new LoadEnvError(
      'Thiếu SEED_BOT_PASSWORD. Chạy `pnpm bootstrap` (tự sinh) hoặc đặt biến này trong apps/server/.env, rồi `pnpm seed:bots`.',
    );
  }
  if (value.length < PASSWORD_MIN_LEN || value.length > PASSWORD_MAX_LEN) {
    throw new LoadEnvError(
      `SEED_BOT_PASSWORD phải dài ${PASSWORD_MIN_LEN}–${PASSWORD_MAX_LEN} ký tự (cùng luật với pnpm seed:bots).`,
    );
  }
  return value;
}

export function resolveLoadEnv(processEnv: EnvSource, fileEnv: EnvSource): LoadEnv {
  const get = (name: string): string | undefined => pick(name, processEnv, fileEnv);
  const cors = (get('CORS_ORIGINS') ?? DEFAULT_CORS_ORIGINS)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  return {
    botPassword: toPassword(get('SEED_BOT_PASSWORD')),
    serverPort: toInt('PORT', get('PORT'), DEFAULT_SERVER_PORT, 1, 65_535),
    clientPort: toInt('CLIENT_PORT', get('CLIENT_PORT'), DEFAULT_CLIENT_PORT, 1, 65_535),
    corsOrigins: cors,
    seedBotCount: toInt('SEED_BOT_COUNT', get('SEED_BOT_COUNT'), DEFAULT_SEED_BOT_COUNT, 1, 999),
    socketConnectPerMinPerIp: toInt(
      'RL_SOCKET_CONNECT_PER_MIN_PER_IP',
      get('RL_SOCKET_CONNECT_PER_MIN_PER_IP'),
      DEFAULT_SOCKET_CONNECT_PER_MIN_PER_IP,
      1,
      Number.MAX_SAFE_INTEGER,
    ),
    channel: toChannel(get('DW_E2E_CHANNEL')),
    serverUrl: toUrl('DW_LOAD_SERVER_URL', get('DW_LOAD_SERVER_URL')),
    clientUrl: toUrl('DW_LOAD_CLIENT_URL', get('DW_LOAD_CLIENT_URL')),
  };
}

export interface Targets {
  serverUrl: string;
  clientUrl: string;
}

/** URL server và client: tham số dòng lệnh > env `DW_LOAD_*_URL` > `http://localhost:<PORT | CLIENT_PORT>`. */
export function resolveTargets(args: { server: string | null; client: string | null }, env: LoadEnv): Targets {
  return {
    serverUrl: args.server ?? env.serverUrl ?? `http://localhost:${env.serverPort}`,
    clientUrl: args.client ?? env.clientUrl ?? `http://localhost:${env.clientPort}`,
  };
}

/** Thay mọi lần xuất hiện của `secret` trong `text` bằng `***` (thông báo lỗi của trình duyệt, fetch…). */
export function redact(text: string, secret: string): string {
  return secret === '' ? text : text.split(secret).join('***');
}

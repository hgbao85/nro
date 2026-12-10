// Parse env → AppConfig (D-03, D-17; ARCHITECTURE.md mục 15.1, AR-20, AR-21).
// - Thiếu `.env`: dùng mặc định dev.
// - NODE_ENV=test: DATABASE_URL luôn là DATABASE_URL_TEST, Redis mặc định DB /1; REDIS_URL trỏ DB index khác 1 →
//   ConfigError (hàng rào AR-21: REDIS_URL=/0 của dev lọt vào env thì lượt test dừng ngay, không chạy trên DB dev).
// - NODE_ENV=production: thiếu/sai biến bắt buộc → ConfigError chỉ chứa TÊN biến (không bao giờ chứa giá trị).
import type { AppConfig } from './app-config';
import { readAppVersion } from './app-version';
import {
  DEV_DATABASE_URL_TEST,
  DEV_JWT_ACCESS_SECRET,
  DEV_REFRESH_TOKEN_SECRET,
  SECRET_MIN_LEN,
  TEST_REDIS_DB_INDEX,
  TEST_REDIS_URL,
} from './dev-defaults';
import { envSchema, type ParsedEnv } from './env.schema';

export type RawEnv = Readonly<Record<string, string | undefined>>;

/** Phần cố định của khung `chat:send` lớn nhất (`42/game,<ackId 10 chữ số>["chat:send",{…,"text":""}]` = 59 B). */
export const CHAT_FRAME_OVERHEAD_BYTES = 64;
const UTF8_MAX_BYTES_PER_CODE_POINT = 4;

/**
 * Tin chat dài nhất mà client cho gửi (CHAT_MAX_LEN code point sau `normalizeChatText`, mỗi code point tối đa 4 byte
 * trong JSON: UTF-8 tối đa 4 byte, `"` và `\` thành 2 byte; ký tự điều khiển và surrogate lẻ, vốn bị JSON mã hoá 6 byte,
 * đã bị bỏ khi chuẩn hoá) phải vừa một message socket (D-08), nếu không engine.io đóng transport giữa chừng (A-352).
 * Trả tên hai biến khi không vừa.
 */
export function chatFrameViolations(env: Pick<ParsedEnv, 'CHAT_MAX_LEN' | 'SOCKET_MAX_PAYLOAD_BYTES'>): string[] {
  const worst = env.CHAT_MAX_LEN * UTF8_MAX_BYTES_PER_CODE_POINT + CHAT_FRAME_OVERHEAD_BYTES;
  return worst <= env.SOCKET_MAX_PAYLOAD_BYTES ? [] : ['CHAT_MAX_LEN', 'SOCKET_MAX_PAYLOAD_BYTES'];
}

/** Biến bắt buộc phải đặt rõ ở production (ARCHITECTURE.md mục 15.1, cột "Production"). */
export const REQUIRED_IN_PRODUCTION = [
  'CORS_ORIGINS',
  'DATABASE_URL',
  'REDIS_URL',
  'JWT_ACCESS_SECRET',
  'REFRESH_TOKEN_SECRET',
  'COOKIE_SECURE',
  'MIN_CLIENT_VERSION',
  'SMTP_HOST',
  'SMTP_PORT',
  'MAIL_FROM',
  'PUBLIC_APP_URL',
] as const;

export class ConfigError extends Error {
  constructor(readonly variables: readonly string[]) {
    super(`Cấu hình môi trường không hợp lệ. Thiếu hoặc sai biến: ${variables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

const ENV_NAMES = Object.keys(envSchema.shape);

/** Chỉ lấy biến server biết; chuỗi rỗng (`KEY=` trong .env) coi như chưa đặt. */
function pickKnownEnv(env: RawEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of ENV_NAMES) {
    const value = env[name]?.trim();
    if (value !== undefined && value !== '') out[name] = value;
  }
  return out;
}

/** DB index trong REDIS_URL (`redis://host:6379/1` → 1; không có path → 0); URL hỏng → NaN. */
export function redisDbIndexOf(url: string): number {
  try {
    const segment = new URL(url).pathname.replace(/^\//, '');
    return segment === '' ? 0 : Number(segment);
  } catch {
    return Number.NaN;
  }
}

function isWeakSecret(value: string | undefined, devDefault: string): boolean {
  return value === undefined || value.length < SECRET_MIN_LEN || value === devDefault;
}

/** Luật riêng của production (AR-20): secret ≥ 32 ký tự, khác mặc định dev, hai khoá khác nhau; COOKIE_SECURE=true. */
export function productionViolations(raw: Readonly<Record<string, string>>): string[] {
  const names = new Set<string>(REQUIRED_IN_PRODUCTION.filter((name) => raw[name] === undefined));
  const access = raw.JWT_ACCESS_SECRET;
  const refresh = raw.REFRESH_TOKEN_SECRET;
  if (isWeakSecret(access, DEV_JWT_ACCESS_SECRET)) names.add('JWT_ACCESS_SECRET');
  if (isWeakSecret(refresh, DEV_REFRESH_TOKEN_SECRET)) names.add('REFRESH_TOKEN_SECRET');
  if (access !== undefined && access === refresh) {
    names.add('JWT_ACCESS_SECRET');
    names.add('REFRESH_TOKEN_SECRET');
  }
  if (raw.COOKIE_SECURE !== 'true' && raw.COOKIE_SECURE !== '1') names.add('COOKIE_SECURE');
  return [...names];
}

export function loadConfig(env: RawEnv = process.env): AppConfig {
  const raw = pickKnownEnv(env);
  const nodeEnv = raw.NODE_ENV ?? 'development';
  if (nodeEnv === 'test') {
    raw.DATABASE_URL = raw.DATABASE_URL_TEST ?? DEV_DATABASE_URL_TEST;
    raw.REDIS_URL ??= TEST_REDIS_URL;
  }

  const invalid = new Set<string>();
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) invalid.add(String(issue.path[0] ?? 'NODE_ENV'));
  } else {
    for (const name of chatFrameViolations(parsed.data)) invalid.add(name);
  }
  if (nodeEnv === 'production') {
    for (const name of productionViolations(raw)) invalid.add(name);
  }
  if (nodeEnv === 'test' && redisDbIndexOf(raw.REDIS_URL ?? '') !== TEST_REDIS_DB_INDEX) invalid.add('REDIS_URL');
  if (!parsed.success || invalid.size > 0) throw new ConfigError([...invalid].sort());

  const data = parsed.data;
  return Object.freeze({
    ...data,
    CORS_ORIGINS: Object.freeze([...data.CORS_ORIGINS]),
    DEV_TOOLS: data.DEV_TOOLS && data.NODE_ENV === 'development', // bị bỏ qua ngoài development (D-16, D-19)
    APP_VERSION: readAppVersion(),
    isDevelopment: data.NODE_ENV === 'development',
    isTest: data.NODE_ENV === 'test',
    isProduction: data.NODE_ENV === 'production',
  });
}

export interface ConfigExitIo {
  exit: (code: number) => never;
  writeError: (line: string) => void;
}

/** Dùng ở main.ts: lỗi cấu hình → in tên biến ra stderr rồi thoát mã 1 (AR-20). */
export function loadConfigOrExit(env: RawEnv, io: ConfigExitIo): AppConfig {
  try {
    return loadConfig(env);
  } catch (err) {
    if (err instanceof ConfigError) {
      io.writeError(`[dw-server] ${err.message}`);
      return io.exit(1);
    }
    throw err;
  }
}

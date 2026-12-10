// Schema zod cho biến môi trường server (D-17; bảng đầy đủ ở ARCHITECTURE.md mục 15.1).
// Mọi biến có mặc định dev để server chạy được khi không có `.env` (D-03).
// Giá trị gắn "env" trong PROTOCOL.md mục 4 lấy mặc định từ hằng của @dw/shared, không chép lại số.
import {
  ACCESS_TOKEN_TTL_SEC,
  AOI_HYSTERESIS_PX,
  AOI_RADIUS_X,
  AOI_RADIUS_Y,
  AUTOSAVE_INTERVAL_MS,
  CHAT_MAX_LEN,
  CHAT_RATE_COUNT,
  CHAT_RATE_WINDOW_MS,
  CHAT_RAW_MAX_LEN,
  INPUT_MAX_PER_SEC,
  MAP_INSTANCE_CAPACITY,
  MAX_CHARACTERS_PER_ACCOUNT,
  RECONNECT_GRACE_MS,
  REFRESH_TTL_REMEMBER_DAYS,
  REFRESH_TTL_SESSION_HOURS,
  RESET_TOKEN_TTL_MIN,
  SNAPSHOT_EVERY_N_TICKS,
  SOCKET_MAX_PAYLOAD_BYTES,
  VIOLATION_KICK_COUNT,
  VIOLATION_WINDOW_MS,
} from '@dw/shared';
import { z } from 'zod';
import {
  DEV_CORS_ORIGINS,
  DEV_DATABASE_URL,
  DEV_DATABASE_URL_TEST,
  DEV_JWT_ACCESS_SECRET,
  DEV_MAIL_FROM,
  DEV_MIN_CLIENT_VERSION,
  DEV_PUBLIC_APP_URL,
  DEV_REDIS_URL,
  DEV_REFRESH_TOKEN_SECRET,
} from './dev-defaults';

const MAX_INT = 2_147_483_647;
const DAY_MS = 86_400_000;

const int = (def: number, min = 0, max = MAX_INT) => z.coerce.number().int().min(min).max(max).default(def);
const flag = (def: boolean) =>
  z
    .enum(['true', 'false', '1', '0'])
    .default(def ? 'true' : 'false')
    .transform((v) => v === 'true' || v === '1');
const urlWithScheme = (def: string, schemes: readonly string[]) =>
  z
    .string()
    .default(def)
    .refine((v) => schemes.some((s) => v.startsWith(s)), { message: `phải bắt đầu bằng ${schemes.join(' hoặc ')}` });

const isHttpOrigin = (value: string): boolean => {
  try {
    const u = new URL(value);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.origin === value;
  } catch {
    return false;
  }
};

/** "a,b" → ["a","b"]; mỗi phần tử phải là origin http(s) đúng dạng (không có dấu / cuối). */
const originList = z
  .string()
  .default(DEV_CORS_ORIGINS)
  .transform((raw, ctx) => {
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (list.length === 0 || !list.every(isHttpOrigin)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'danh sách origin không hợp lệ' });
      return z.NEVER;
    }
    return list;
  });

const PG_SCHEMES = ['postgresql://', 'postgres://'] as const;
const REDIS_SCHEMES = ['redis://', 'rediss://'] as const;

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(3000, 0, 65_535),
  CLIENT_PORT: int(5173, 1, 65_535),
  CORS_ORIGINS: originList,
  DATABASE_URL: urlWithScheme(DEV_DATABASE_URL, PG_SCHEMES),
  DATABASE_URL_TEST: urlWithScheme(DEV_DATABASE_URL_TEST, PG_SCHEMES),
  REDIS_URL: urlWithScheme(DEV_REDIS_URL, REDIS_SCHEMES),
  JWT_ACCESS_SECRET: z.string().min(1).default(DEV_JWT_ACCESS_SECRET),
  REFRESH_TOKEN_SECRET: z.string().min(1).default(DEV_REFRESH_TOKEN_SECRET),
  ACCESS_TOKEN_TTL_SEC: int(ACCESS_TOKEN_TTL_SEC, 30, 86_400),
  REFRESH_TTL_REMEMBER_DAYS: int(REFRESH_TTL_REMEMBER_DAYS, 1, 365),
  REFRESH_TTL_SESSION_HOURS: int(REFRESH_TTL_SESSION_HOURS, 1, 24 * 30),
  RESET_TOKEN_TTL_MIN: int(RESET_TOKEN_TTL_MIN, 1, 24 * 60),
  COOKIE_SECURE: flag(false),
  LOGIN_MAX_FAILS: int(5, 1, 1000),
  LOGIN_FAIL_WINDOW_MIN: int(15, 1, 24 * 60),
  LOGIN_LOCK_MIN: int(15, 1, 24 * 60),
  RL_REGISTER_PER_HOUR_PER_IP: int(5, 1),
  RL_LOGIN_PER_10MIN_PER_IP: int(20, 1),
  RL_REFRESH_PER_MIN_PER_IP: int(30, 1),
  RL_FORGOT_PER_HOUR_PER_EMAIL: int(3, 1),
  RL_FORGOT_PER_HOUR_PER_IP: int(10, 1),
  RL_RESET_PER_HOUR_PER_IP: int(10, 1),
  RL_CHAR_CREATE_PER_HOUR: int(10, 1),
  RL_CHAR_DELETE_PER_HOUR: int(10, 1),
  RL_STATUS_PER_MIN_PER_IP: int(60, 1),
  RL_API_PER_MIN_PER_IP: int(300, 1),
  RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT: int(10, 1),
  RL_SOCKET_CONNECT_PER_MIN_PER_IP: int(60, 1),
  AUTOSAVE_INTERVAL_MS: int(AUTOSAVE_INTERVAL_MS, 1000, DAY_MS),
  RECONNECT_GRACE_MS: int(RECONNECT_GRACE_MS, 0, DAY_MS),
  SNAPSHOT_EVERY_N_TICKS: int(SNAPSHOT_EVERY_N_TICKS, 1, 20),
  AOI_RADIUS_X: int(AOI_RADIUS_X, 1),
  AOI_RADIUS_Y: int(AOI_RADIUS_Y, 1),
  AOI_HYSTERESIS_PX: int(AOI_HYSTERESIS_PX, 0),
  MAP_INSTANCE_CAPACITY: int(MAP_INSTANCE_CAPACITY, 1, 10_000),
  MAX_INSTANCES_PER_MAP: int(10, 1, 1000), // D-38
  MAX_CHARACTERS_PER_ACCOUNT: int(MAX_CHARACTERS_PER_ACCOUNT, 1, 100),
  INPUT_MAX_PER_SEC: int(INPUT_MAX_PER_SEC, 1, 1000),
  SOCKET_MAX_PAYLOAD_BYTES: int(SOCKET_MAX_PAYLOAD_BYTES, 256, 1_048_576),
  SOCKET_PING_INTERVAL_MS: int(5000, 1000, 600_000),
  SOCKET_PING_TIMEOUT_MS: int(5000, 1000, 600_000),
  VIOLATION_KICK_COUNT: int(VIOLATION_KICK_COUNT, 1, 10_000),
  VIOLATION_WINDOW_MS: int(VIOLATION_WINDOW_MS, 100, DAY_MS),
  IDLE_TIMEOUT_MS: int(1_800_000, 1000, DAY_MS),
  // ≤ CHAT_RAW_MAX_LEN / 2 = 200: tin đã chuẩn hoá luôn lọt giới hạn thô của zod (≤ 2 code unit mỗi code point);
  // khung `chat:send` còn phải vừa SOCKET_MAX_PAYLOAD_BYTES (kiểm chéo ở load-config.ts, A-352)
  CHAT_MAX_LEN: int(CHAT_MAX_LEN, 1, CHAT_RAW_MAX_LEN / 2),
  CHAT_RATE_COUNT: int(CHAT_RATE_COUNT, 1, 1000),
  CHAT_RATE_WINDOW_MS: int(CHAT_RATE_WINDOW_MS, 100, DAY_MS),
  MIN_CLIENT_VERSION: z
    .string()
    .regex(/^\d+\.\d+\.\d+$/, 'phải có dạng x.y.z')
    .default(DEV_MIN_CLIENT_VERSION),
  MAINTENANCE_MODE: flag(false),
  DEV_TOOLS: flag(false),
  METRICS_LOG_INTERVAL_MS: int(10_000, 1000, DAY_MS),
  // `localhost` theo D-17; MailService nối `localhost` qua 127.0.0.1 (QA-P1-07, mail/smtp-transport-options.ts)
  SMTP_HOST: z.string().min(1).default('localhost'),
  SMTP_PORT: int(1025, 1, 65_535),
  MAIL_FROM: z.string().min(3).default(DEV_MAIL_FROM),
  PUBLIC_APP_URL: z.string().url().default(DEV_PUBLIC_APP_URL),
  GAME_INSTANCE_ID: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .default('game-1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SEED_ADMIN_PASSWORD: z.string().optional(), // không có mặc định trong code (AR-19)
  SEED_BOT_PASSWORD: z.string().optional(),
  SEED_BOT_COUNT: int(20, 1, 999),
});

export type ParsedEnv = z.output<typeof envSchema>;
export type EnvName = keyof ParsedEnv;

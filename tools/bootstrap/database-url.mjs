// Lấy DATABASE_URL cho bước chờ PostgreSQL và migrate (ARCHITECTURE.md mục 15.1, DATABASE.md mục 8.1).
// Thứ tự ưu tiên giống Prisma và dotenv: biến môi trường của tiến trình > apps/server/.env > mặc định dev.
// Không bao giờ in mật khẩu trong URL: thông báo lỗi chỉ nêu host và cổng.
// Mặc định trùng DEV_DATABASE_URL của server (apps/server/src/infra/config/dev-defaults.ts): host 127.0.0.1 vì
// PostgreSQL của compose chỉ bind IPv4 (A-63), còn Prisma nối `localhost` qua `::1` trước (QA-P1-07).
import { BootstrapError } from './errors.mjs';

export const DEFAULT_DATABASE_URL =
  'postgresql://dw:dw_dev_password@127.0.0.1:5432/dragonworld?schema=public&connection_limit=10';
const DEFAULT_PORT = 5432;

/**
 * @param {Map<string, string>} fileVars biến đọc từ apps/server/.env
 * @param {Record<string, string | undefined>} processEnv
 * @returns {{ url: string, source: 'process' | 'file' | 'default' }}
 */
export function resolveDatabaseUrl(fileVars, processEnv) {
  const fromProcess = processEnv.DATABASE_URL;
  if (fromProcess !== undefined && fromProcess.trim() !== '') return { url: fromProcess.trim(), source: 'process' };
  const fromFile = fileVars.get('DATABASE_URL');
  if (fromFile !== undefined && fromFile !== '') return { url: fromFile, source: 'file' };
  return { url: DEFAULT_DATABASE_URL, source: 'default' };
}

/**
 * @param {string} url
 * @returns {{ host: string, port: number, user: string, database: string }}
 */
export function parseDatabaseUrl(url) {
  const hint =
    'Sửa DATABASE_URL trong apps/server/.env theo mẫu ở apps/server/.env.example (ARCHITECTURE.md mục 15.1).';
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new BootstrapError('DATABASE_URL không phải URL hợp lệ.', hint);
  }
  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new BootstrapError(`DATABASE_URL phải bắt đầu bằng postgresql:// (đang là ${parsed.protocol}//).`, hint);
  }
  const host = parsed.hostname.replace(/^\[(.*)\]$/, '$1');
  if (host === '') throw new BootstrapError('DATABASE_URL thiếu host.', hint);
  const port = parsed.port === '' ? DEFAULT_PORT : Number(parsed.port);
  const user = decodeURIComponent(parsed.username) || 'postgres';
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, '')) || user;
  return { host, port, user, database };
}

/** Chuỗi host:port để in ra màn hình (IPv6 đặt trong ngoặc vuông). */
export function describeEndpoint({ host, port }) {
  return host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`;
}

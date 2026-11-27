// Chờ PostgreSQL sẵn sàng (≤ 60 s, thử lại mỗi 1 s) trước khi chạy `prisma migrate deploy`.
// Chỉ mở TCP là chưa đủ: Docker Desktop nhận kết nối ở cổng đã publish ngay khi container chạy, trước cả lúc
// Postgres lắng nghe (trong lúc chạy script init). Vì vậy mỗi lần thử gửi StartupMessage của giao thức v3
// (không xác thực, không cần thư viện) và đọc byte trả lời đầu tiên:
//   'R' (yêu cầu xác thực) → sẵn sàng; 'E' với SQLSTATE 57P03 → đang khởi động, thử lại;
//   'E' mã khác → server đã chạy (lỗi thật để Prisma báo); đóng kết nối / hết giờ / bị từ chối → thử lại.
// Đóng kết nối ngay sau yêu cầu xác thực là hợp lệ theo giao thức và Postgres không ghi log lỗi.
import { connect } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

const PROTOCOL_V3 = 196608;
const SQLSTATE_CANNOT_CONNECT_NOW = '57P03';
const PROBE_TIMEOUT_MS = 2000;

/**
 * @param {string} user
 * @param {string} database
 */
export function buildStartupMessage(user, database) {
  const params = Buffer.from(`user\0${user}\0database\0${database}\0application_name\0dw-bootstrap\0\0`, 'utf8');
  const message = Buffer.alloc(8 + params.length);
  message.writeInt32BE(message.length, 0);
  message.writeInt32BE(PROTOCOL_V3, 4);
  params.copy(message, 8);
  return message;
}

/**
 * Đọc phản hồi đầu tiên của server. Trả `null` khi chưa đủ byte để kết luận.
 * @param {Buffer} data
 * @returns {'ready' | 'starting' | 'unknown' | null}
 */
export function interpretResponse(data) {
  if (data.length === 0) return null;
  const type = String.fromCharCode(data[0] ?? 0);
  if (type === 'R') return 'ready';
  if (type !== 'E') return 'unknown';
  if (data.length < 5) return null;
  const length = data.readInt32BE(1);
  if (data.length < 1 + length) return null;
  // Các trường của ErrorResponse: 1 byte mã trường + chuỗi kết thúc bằng \0; trường 'C' là SQLSTATE.
  let offset = 5;
  while (offset < 1 + length && data[offset] !== 0) {
    const field = String.fromCharCode(data[offset] ?? 0);
    const end = data.indexOf(0, offset + 1);
    if (end < 0) break;
    if (field === 'C')
      return data.toString('utf8', offset + 1, end) === SQLSTATE_CANNOT_CONNECT_NOW ? 'starting' : 'ready';
    offset = end + 1;
  }
  return 'ready';
}

/**
 * Một lần thử kết nối.
 * @param {{ host: string, port: number, user: string, database: string, timeoutMs?: number }} target
 * @returns {Promise<{ ok: boolean, reason: string }>}
 */
export function probePostgres({ host, port, user, database, timeoutMs = PROBE_TIMEOUT_MS }) {
  return new Promise((resolve) => {
    let settled = false;
    let received = Buffer.alloc(0);
    const socket = connect({ host, port });
    const finish = (ok, reason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.removeAllListeners('data');
      // Đóng nhẹ (FIN) rồi huỷ hẳn sau 1 s; unref để socket còn treo không giữ tiến trình lại.
      socket.end();
      socket.unref();
      setTimeout(() => socket.destroy(), 1000).unref();
      resolve({ ok, reason });
    };
    const timer = setTimeout(() => finish(false, 'timeout'), timeoutMs);
    socket.once('connect', () => socket.write(buildStartupMessage(user, database)));
    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      const verdict = interpretResponse(received);
      if (verdict === 'ready') finish(true, 'ready');
      else if (verdict === 'starting') finish(false, 'starting');
      else if (verdict === 'unknown') finish(false, 'unknown-response');
    });
    socket.on('error', (error) =>
      finish(false, 'code' in error && typeof error.code === 'string' ? error.code : 'error'),
    );
    socket.on('close', () => finish(false, 'closed'));
  });
}

/**
 * Thử lại tới khi sẵn sàng hoặc hết `totalMs`.
 * @param {{ host: string, port: number, user: string, database: string }} target
 * @param {{ totalMs?: number, intervalMs?: number, probe?: typeof probePostgres, now?: () => number,
 *   sleep?: (ms: number) => Promise<unknown>, onRetry?: (attempt: number, reason: string) => void }} [options]
 * @returns {Promise<{ ok: boolean, attempts: number, reason: string }>}
 */
export async function waitForPostgres(target, options = {}) {
  const { totalMs = 60_000, intervalMs = 1_000, probe = probePostgres, now = Date.now, sleep = delay } = options;
  const deadline = now() + totalMs;
  let attempts = 0;
  for (;;) {
    attempts += 1;
    const remaining = deadline - now();
    const result = await probe({ ...target, timeoutMs: Math.max(1, Math.min(PROBE_TIMEOUT_MS, remaining)) });
    if (result.ok) return { ok: true, attempts, reason: result.reason };
    if (now() + intervalMs > deadline) return { ok: false, attempts, reason: result.reason };
    options.onRetry?.(attempts, result.reason);
    await sleep(intervalMs);
  }
}

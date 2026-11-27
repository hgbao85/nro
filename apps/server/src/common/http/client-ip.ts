// IP thật của client ở GĐ1: lấy từ socket TCP, KHÔNG tin X-Forwarded-For (`trust proxy = false`, AR-17, PROTOCOL.md mục 9).
import { isIPv4 } from 'node:net';
import type { Request } from 'express';

const MAPPED_V4_PREFIX = '::ffff:';

/** `::ffff:127.0.0.1` → `127.0.0.1` để một máy không có hai khoá rate limit khác nhau. */
export function normalizeIp(ip: string): string {
  const lower = ip.toLowerCase();
  if (lower.startsWith(MAPPED_V4_PREFIX) && isIPv4(lower.slice(MAPPED_V4_PREFIX.length))) {
    return lower.slice(MAPPED_V4_PREFIX.length);
  }
  return lower;
}

export function clientIp(req: Pick<Request, 'socket'>): string {
  const raw = req.socket.remoteAddress;
  return raw ? normalizeIp(raw) : 'unknown';
}

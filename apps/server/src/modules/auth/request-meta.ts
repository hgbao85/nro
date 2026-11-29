// IP (từ socket TCP, không tin X-Forwarded-For, AR-17) và user-agent (cắt 256 ký tự) để ghi auth_sessions/audit_logs
// (DATABASE.md mục 12.2). Cột `ip` kiểu inet: chuỗi không phải IP hợp lệ → NULL.
import { isIP } from 'node:net';
import type { Request } from 'express';
import { clientIp } from '../../common/http/client-ip';

export const USER_AGENT_MAX_LEN = 256;

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

export function requestMetaOf(req: Pick<Request, 'socket' | 'headers'>): RequestMeta {
  const ip = clientIp(req);
  const ua = req.headers['user-agent'];
  return {
    ip: isIP(ip) === 0 ? null : ip,
    userAgent: typeof ua === 'string' && ua.length > 0 ? ua.slice(0, USER_AGENT_MAX_LEN) : null,
  };
}

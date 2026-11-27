// Chuẩn hoá một bản ghi audit trước khi ghi `audit_logs` (DATABASE.md mục 4.14, 12.2):
// cắt chuỗi theo độ dài cột, IP không hợp lệ thành NULL, metadata không bao giờ chứa mật khẩu/token/hash.
import { isIP } from 'node:net';
import type { Prisma } from '@prisma/client';
import { normalizeIp } from '../../common/http/client-ip';

export interface AuditEntry {
  /** `domain.action[.result]`, ví dụ `auth.login.fail`, `session.kick`, `dev.stats.set`. */
  action: string;
  actorAccountId?: string | null;
  characterId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  meta?: Readonly<Record<string, unknown>> | null;
}

const SECRET_KEY = /pass|token|hash|secret|cookie|authorization/i;
const MAX_META_DEPTH = 5;

const cut = (value: string | null | undefined, max: number): string | null =>
  value === undefined || value === null || value.length === 0 ? null : value.slice(0, max);

/** Bỏ khoá nhạy cảm ở mọi cấp, chỉ giữ giá trị JSON (chuỗi, số hữu hạn, boolean, null, mảng, object thường). */
function sanitizeJson(value: unknown, depth: number): Prisma.InputJsonValue | null | undefined {
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'bigint') return value.toString();
  if (depth >= MAX_META_DEPTH || typeof value !== 'object') return undefined;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJson(item, depth + 1) ?? null);
  }
  const out: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, item] of Object.entries(value)) {
    if (SECRET_KEY.test(key)) continue;
    const clean = sanitizeJson(item, depth + 1);
    if (clean !== undefined) out[key] = clean;
  }
  return out;
}

export function sanitizeAuditMeta(meta: Readonly<Record<string, unknown>>): Prisma.InputJsonObject {
  const clean = sanitizeJson(meta, 0);
  return typeof clean === 'object' && clean !== null && !Array.isArray(clean) ? (clean as Prisma.InputJsonObject) : {};
}

export function toAuditLogData(entry: AuditEntry): Prisma.AuditLogUncheckedCreateInput {
  const ip = entry.ip !== undefined && entry.ip !== null && isIP(entry.ip) !== 0 ? normalizeIp(entry.ip) : null;
  const data: Prisma.AuditLogUncheckedCreateInput = {
    action: entry.action.slice(0, 64),
    actorAccountId: entry.actorAccountId ?? null,
    characterId: entry.characterId ?? null,
    targetType: cut(entry.targetType, 32),
    targetId: cut(entry.targetId, 64),
    ip,
    userAgent: cut(entry.userAgent, 256),
  };
  if (entry.meta !== undefined && entry.meta !== null) data.metadata = sanitizeAuditMeta(entry.meta);
  return data;
}

import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import { sanitizeAuditMeta, toAuditLogData } from './audit-entry';
import { AuditService } from './audit.service';

describe('toAuditLogData', () => {
  it('cắt chuỗi theo cột, IP hỏng → NULL, IPv4-mapped được chuẩn hoá', () => {
    const data = toAuditLogData({
      action: 'auth.login.fail',
      ip: '::ffff:127.0.0.1',
      userAgent: 'u'.repeat(300),
      targetId: 't'.repeat(80),
    });
    expect(data).toMatchObject({ action: 'auth.login.fail', ip: '127.0.0.1', actorAccountId: null, characterId: null });
    expect(data.userAgent?.length).toBe(256);
    expect(data.targetId?.length).toBe(64);
    expect(toAuditLogData({ action: 'x', ip: 'not-an-ip' }).ip).toBeNull();
    expect('metadata' in toAuditLogData({ action: 'x' })).toBe(false);
  });

  it('metadata không bao giờ chứa mật khẩu, token, hash (DATABASE.md mục 12.2)', () => {
    const meta = sanitizeAuditMeta({
      reason: 'PROTOCOL_VIOLATION',
      counts: { RATE_LIMITED: 3 },
      password: 'p',
      nested: { refreshToken: 'r', passwordHash: 'h', ok: 1, big: 10n },
      list: [{ accessToken: 'a', keep: true }],
      bad: Number.NaN,
    });
    expect(meta).toEqual({
      reason: 'PROTOCOL_VIOLATION',
      counts: { RATE_LIMITED: 3 },
      nested: { ok: 1, big: '10' },
      list: [{ keep: true }],
    });
  });
});

describe('AuditService', () => {
  it('ghi bất đồng bộ; lỗi DB không lan ra nơi gọi', async () => {
    const create = vi.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce({ id: 1n });
    const svc = new AuditService({ auditLog: { create } } as unknown as PrismaService);
    expect(() => svc.record({ action: 'session.kick', meta: { reason: 'X' } })).not.toThrow();
    svc.record({ action: 'auth.register', actorAccountId: '6f1c0000-0000-4000-8000-000000000001' });
    await svc.flush();
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1]?.[0]).toMatchObject({ data: { action: 'auth.register' } });
  });
});

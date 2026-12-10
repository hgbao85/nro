import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import { sanitizeAuditMeta, toAuditLogData } from './audit-entry';
import { AUDIT_SHUTDOWN_FLUSH_MS, AuditService } from './audit.service';

Logger.overrideLogger(false);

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

  describe('flush có hạn (A-300)', () => {
    afterEach(() => vi.useRealTimers());

    const hungService = () => {
      const create = vi.fn(() => new Promise<never>(() => undefined));
      const svc = new AuditService({ auditLog: { create } } as unknown as PrismaService);
      svc.record({ action: 'session.kick', meta: { reason: 'SERVER_SHUTDOWN' } });
      return svc;
    };

    it('flush(1500) với lệnh ghi treo → false đúng lúc 1 500 ms', async () => {
      vi.useFakeTimers();
      const svc = hungService();
      let result: boolean | undefined;
      void svc.flush(1_500).then((r) => (result = r));
      await vi.advanceTimersByTimeAsync(1_499);
      expect(result).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      expect(result).toBe(false);
    });

    it('beforeApplicationShutdown quá hạn → log audit.flush_timeout { pending }', async () => {
      vi.useFakeTimers();
      const warn = vi.spyOn(Logger.prototype, 'warn');
      const svc = hungService();
      const done = svc.beforeApplicationShutdown();
      await vi.advanceTimersByTimeAsync(AUDIT_SHUTDOWN_FLUSH_MS);
      await done;
      expect(AUDIT_SHUTDOWN_FLUSH_MS).toBe(1_500);
      expect(warn).toHaveBeenCalledWith({ msg: 'audit.flush_timeout', pending: 1 });
    });

    it('bước 5b đã quá hạn → hook không chờ thêm, log audit.flush_timeout ngay (tổng hạn chờ ≤ 14,5 s)', async () => {
      vi.useFakeTimers();
      const warn = vi.spyOn(Logger.prototype, 'warn');
      warn.mockClear();
      const svc = hungService();
      const step5b = svc.flush(AUDIT_SHUTDOWN_FLUSH_MS);
      await vi.advanceTimersByTimeAsync(AUDIT_SHUTDOWN_FLUSH_MS);
      await expect(step5b).resolves.toBe(false);
      let settled = false;
      void svc.beforeApplicationShutdown().then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      expect(warn).toHaveBeenCalledWith({ msg: 'audit.flush_timeout', pending: 1 });
    });

    it('bước 5b xong sau 1 000 ms → hook chỉ chờ 500 ms còn lại của hạn chung', async () => {
      vi.useFakeTimers();
      const warn = vi.spyOn(Logger.prototype, 'warn');
      warn.mockClear();
      const create = vi
        .fn()
        .mockImplementationOnce(() => new Promise((resolve) => setTimeout(() => resolve({ id: 1n }), 1_000)))
        .mockImplementationOnce(() => new Promise<never>(() => undefined));
      const svc = new AuditService({ auditLog: { create } } as unknown as PrismaService);
      svc.record({ action: 'session.kick', meta: { reason: 'SERVER_SHUTDOWN' } });
      const step5b = svc.flush(AUDIT_SHUTDOWN_FLUSH_MS);
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(step5b).resolves.toBe(true);
      svc.record({ action: 'auth.password_reset.request' }); // ghi sau bước 5b, PostgreSQL treo
      let settled = false;
      void svc.beforeApplicationShutdown().then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(499);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      expect(warn).toHaveBeenCalledWith({ msg: 'audit.flush_timeout', pending: 1 });
    });

    it('flush() không hạn vẫn chờ hết; có hạn mà xong sớm → true', async () => {
      let finish: () => void = () => undefined;
      const create = vi.fn(() => new Promise<{ id: bigint }>((resolve) => (finish = () => resolve({ id: 1n }))));
      const svc = new AuditService({ auditLog: { create } } as unknown as PrismaService);
      svc.record({ action: 'session.kick' });
      let settled = false;
      const all = svc.flush().then((r) => {
        settled = true;
        return r;
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(settled).toBe(false);
      finish();
      await expect(all).resolves.toBe(true);
      await expect(svc.flush(1_500)).resolves.toBe(true);
    });
  });
});

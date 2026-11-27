// P1-15: migration GĐ1 tạo đủ 7 bảng + ràng buộc p1_constraints; seed idempotent; omit hash toàn cục;
// P1-16: AuditService ghi audit_logs (DATABASE.md mục 5, 8.3, 8.5, 11, 12.2).
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { ADMIN_USERNAME, seedAdmin, seedBaseline } from '../prisma/seed';
import { resetTestData } from './support/reset-test-data';
import { createTestApp, type TestApp } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

const GD1_TABLES = [
  'accounts',
  'announcements',
  'audit_logs',
  'auth_sessions',
  'characters',
  'password_reset_tokens',
  'server_settings',
];
const P1_CHECKS = [
  'accounts_email_lower_check',
  'accounts_username_normalized_lower_check',
  'characters_gems_check',
  'characters_gold_check',
  'characters_level_check',
  'characters_name_normalized_alive_check',
  'characters_stats_check',
];

describe('DB test sau migrate deploy', () => {
  const prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: resolveTestTargets().databaseUrl }));

  beforeAll(async () => {
    await resetTestData();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('đúng 7 bảng GĐ1 (ngoài _prisma_migrations) và đủ CHECK của p1_constraints', async () => {
    const tables = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1`;
    expect(tables.map((t) => t.tablename)).toEqual(GD1_TABLES);
    const checks = await prisma.$queryRaw<{ conname: string }[]>`
      SELECT conname FROM pg_constraint WHERE contype = 'c' AND connamespace = 'public'::regnamespace ORDER BY 1`;
    expect(checks.map((c) => c.conname)).toEqual(P1_CHECKS);
  });

  it('CHECK chặn email chữ hoa', async () => {
    await expect(
      prisma.account.create({
        data: {
          username: 'upper_case',
          usernameNormalized: 'upper_case',
          email: 'Upper@Example.test',
          passwordHash: 'x',
          termsVersion: '1.0',
          termsAcceptedAt: new Date(),
        },
      }),
    ).rejects.toThrow();
  });

  it('seed chạy 2 lần không nhân đôi (terms 1, thông báo 3 với 2 đang bật, admin 1)', async () => {
    const password = 'seed-admin-pass-123';
    for (let i = 0; i < 2; i += 1) {
      await seedBaseline(prisma);
      await seedAdmin(prisma, { nodeEnv: 'test', password });
    }
    expect(await prisma.serverSetting.count()).toBe(1);
    expect(await prisma.announcement.count()).toBe(3);
    expect(await prisma.announcement.count({ where: { isActive: true } })).toBe(2);
    const admins = await prisma.account.findMany({ where: { usernameNormalized: ADMIN_USERNAME } });
    expect(admins).toHaveLength(1);
    expect(admins[0]?.role).toBe('ADMIN');
    const terms = await prisma.serverSetting.findUniqueOrThrow({ where: { key: 'terms' } });
    expect(terms.value).toMatchObject({ version: '1.0', content: expect.stringContaining('Dragon World') });
  });
});

describe('PrismaService + AuditService trong app', () => {
  let t: TestApp;

  beforeAll(async () => {
    await resetTestData();
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it('passwordHash bị omit toàn cục, chỉ lấy được khi bật lại rõ ràng', async () => {
    const prisma = t.app.get(PrismaService);
    await seedAdmin(prisma as unknown as PrismaClient, { nodeEnv: 'test', password: 'seed-admin-pass-123' });
    const plain = await prisma.account.findUniqueOrThrow({ where: { usernameNormalized: ADMIN_USERNAME } });
    expect('passwordHash' in plain).toBe(false);
    const withHash = await prisma.account.findUniqueOrThrow({
      where: { usernameNormalized: ADMIN_USERNAME },
      omit: { passwordHash: false },
    });
    expect(withHash.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('AuditService.record ghi audit_logs, metadata đã lọc khoá nhạy cảm', async () => {
    const audit = t.app.get(AuditService);
    audit.record({
      action: 'session.kick',
      ip: '::ffff:127.0.0.1',
      meta: { reason: 'PROTOCOL_VIOLATION', token: 'x' },
    });
    await audit.flush();
    const rows = await t.app.get(PrismaService).auditLog.findMany({ where: { action: 'session.kick' } });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.ip).toBe('127.0.0.1');
    expect(rows[0]?.metadata).toEqual({ reason: 'PROTOCOL_VIOLATION' });
  });
});

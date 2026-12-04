import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { PASSWORD_MAX_LEN, PASSWORD_MIN_LEN } from '@dw/shared';
import { ADMIN_SEED_MESSAGES, seedAdmin } from './admin.seed';
import { buildSeedAnnouncements, SEED_ANNOUNCEMENT_IDS, seedAnnouncements } from './announcements.seed';
import { readTermsContent, seedTerms, TERMS_VERSION } from './terms.seed';

describe('announcements seed (DATABASE.md mục 11.2)', () => {
  const now = new Date('2026-12-01T00:00:00.000Z');

  it('3 dòng id cố định, 2 đang bật, 1 đã tắt; sự kiện kéo dài 30 ngày', () => {
    const rows = buildSeedAnnouncements(now);
    expect(rows.map((r) => r.id)).toEqual(Object.values(SEED_ANNOUNCEMENT_IDS));
    expect(rows.filter((r) => r.isActive).length).toBe(2);
    expect(rows[0]?.endsAt).toEqual(new Date('2026-12-31T00:00:00.000Z'));
    expect(rows.map((r) => r.kind)).toEqual(['EVENT', 'MAINTENANCE', 'EVENT']);
  });

  it('upsert theo id với update rỗng (idempotent)', async () => {
    const upsert = vi.fn(async () => ({}));
    await seedAnnouncements({ announcement: { upsert } } as unknown as PrismaClient, now);
    expect(upsert).toHaveBeenCalledTimes(3);
    for (const call of upsert.mock.calls as unknown as Array<[{ update: object; where: { id: string } }]>) {
      expect(call[0].update).toEqual({});
    }
  });
});

describe('terms seed (DATABASE.md mục 11.1)', () => {
  it('đọc file điều khoản tiếng Việt và upsert key terms', async () => {
    expect((await readTermsContent()).length).toBeGreaterThan(200);
    const upsert = vi.fn(async () => ({}));
    await seedTerms({ serverSetting: { upsert } } as unknown as PrismaClient);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: 'terms' },
        update: {},
        create: expect.objectContaining({ key: 'terms' }),
      }),
    );
    expect(TERMS_VERSION).toBe('1.0');
  });
});

describe('admin seed (DATABASE.md mục 11.3, AR-19)', () => {
  const prismaWith = (existing: { id: string; passwordHash: string } | null) => {
    const account = {
      findUnique: vi.fn(async () => existing),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    };
    return { prisma: { account } as unknown as PrismaClient, account };
  };

  it('production hoặc thiếu mật khẩu → không ghi gì', async () => {
    const { prisma, account } = prismaWith(null);
    expect(await seedAdmin(prisma, { nodeEnv: 'production', password: 'x'.repeat(12) })).toBe('skipped_production');
    expect(await seedAdmin(prisma, { nodeEnv: 'development', password: undefined })).toBe('skipped_no_password');
    expect(await seedAdmin(prisma, { nodeEnv: 'development', password: 'short' })).toBe('skipped_invalid_password');
    expect(account.findUnique).not.toHaveBeenCalled();
  });

  it('cảnh báo thiếu mật khẩu chỉ đúng hai cách sửa: pnpm bootstrap, hoặc tự đặt rồi pnpm db:seed (QA-P1-06)', () => {
    const text = ADMIN_SEED_MESSAGES.skipped_no_password;
    expect(text).toMatch(/^Cảnh báo: thiếu SEED_ADMIN_PASSWORD/);
    expect(text).toContain('chạy pnpm bootstrap (điền mật khẩu ngẫu nhiên');
    expect(text).toContain('không đổi giá trị đã có');
    expect(text).toContain(`tự đặt SEED_ADMIN_PASSWORD dài ${PASSWORD_MIN_LEN}–${PASSWORD_MAX_LEN} ký tự`);
    expect(text).toMatch(/rồi chạy pnpm db:seed\.$/);
    expect(text).not.toContain('để sinh');
  });

  it('tạo khi chưa có; chạy lại cùng mật khẩu → không đổi; mật khẩu mới → cập nhật hash', async () => {
    const first = prismaWith(null);
    expect(await seedAdmin(first.prisma, { nodeEnv: 'development', password: 'admin-pass-1' })).toBe('created');
    const created = (
      first.account.create.mock.calls as unknown as Array<[{ data: { passwordHash: string; role: string } }]>
    )[0]?.[0];
    expect(created?.data.role).toBe('ADMIN');
    const hash = created?.data.passwordHash ?? '';
    expect(hash.startsWith('$argon2id$')).toBe(true);

    const again = prismaWith({ id: 'a1', passwordHash: hash });
    expect(await seedAdmin(again.prisma, { nodeEnv: 'development', password: 'admin-pass-1' })).toBe('unchanged');
    expect(again.account.update).not.toHaveBeenCalled();
    expect(await seedAdmin(again.prisma, { nodeEnv: 'development', password: 'admin-pass-2' })).toBe('updated');
    expect(again.account.update).toHaveBeenCalledTimes(1);
  });
});

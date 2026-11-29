import { PROTOCOL_VERSION } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import type { PrismaService } from '../../infra/prisma/prisma.service';
import { type AnnouncementRow, buildPublicStatus, MAX_PUBLIC_ANNOUNCEMENTS, toAnnouncementDto } from './public-status';
import { ServerStatusService, TermsSettingMissingError } from './server-status.service';

const NOW = new Date('2026-12-01T00:00:00.000Z');

function row(id: number, kind: AnnouncementRow['kind'], extra: Partial<AnnouncementRow> = {}): AnnouncementRow {
  return {
    id: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
    kind,
    title: `T${id}`,
    body: `<b>B${id}</b>`,
    startsAt: null,
    endsAt: null,
    ...extra,
  };
}

describe('toAnnouncementDto', () => {
  it('giữ nguyên văn bản (không escape ở server), ngày thành ISO hoặc null', () => {
    const dto = toAnnouncementDto(row(1, 'EVENT', { startsAt: NOW, endsAt: new Date('2026-12-31T00:00:00.000Z') }));
    expect(dto).toEqual({
      id: '00000000-0000-4000-8000-000000000001',
      kind: 'EVENT',
      title: 'T1',
      body: '<b>B1</b>',
      startsAt: '2026-12-01T00:00:00.000Z',
      endsAt: '2026-12-31T00:00:00.000Z',
    });
    expect(Object.keys(dto).sort()).toEqual(['body', 'endsAt', 'id', 'kind', 'startsAt', 'title']);
  });
});

describe('buildPublicStatus (PROTOCOL.md mục 10.5)', () => {
  const base = { now: NOW, minClientVersion: '0.1.0' };

  it('maintenance lấy từ thông báo MAINTENANCE đầu tiên (priority cao nhất); active = MAINTENANCE_MODE', () => {
    const start = new Date('2026-12-07T02:00:00.000Z');
    const status = buildPublicStatus({
      ...base,
      maintenanceMode: true,
      announcements: [row(1, 'EVENT'), row(2, 'MAINTENANCE', { startsAt: start }), row(3, 'MAINTENANCE')],
    });
    expect(status.maintenance).toEqual({
      active: true,
      message: '<b>B2</b>',
      startsAt: '2026-12-07T02:00:00.000Z',
      endsAt: null,
    });
    expect(status.announcements.map((a) => a.title)).toEqual(['T1', 'T2', 'T3']);
    expect(status.serverTime).toBe(NOW.getTime());
    expect(status.protocolVersion).toBe(PROTOCOL_VERSION);
    expect(status.minClientVersion).toBe('0.1.0');
  });

  it('không có thông báo nào: maintenance null, danh sách rỗng', () => {
    const status = buildPublicStatus({ ...base, maintenanceMode: false, announcements: [] });
    expect(status.maintenance).toEqual({ active: false, message: null, startsAt: null, endsAt: null });
    expect(status.announcements).toEqual([]);
  });

  it(`cắt còn tối đa ${MAX_PUBLIC_ANNOUNCEMENTS} thông báo`, () => {
    const many = Array.from({ length: MAX_PUBLIC_ANNOUNCEMENTS + 3 }, (_, i) => row(i + 1, 'EVENT'));
    expect(buildPublicStatus({ ...base, maintenanceMode: false, announcements: many }).announcements).toHaveLength(
      MAX_PUBLIC_ANNOUNCEMENTS,
    );
  });
});

describe('ServerStatusService', () => {
  const config = { MAINTENANCE_MODE: true, MIN_CLIENT_VERSION: '0.2.0' } as unknown as AppConfig;

  function serviceWith(value: unknown, rows: AnnouncementRow[] = []) {
    const prisma = {
      announcement: { findMany: vi.fn(async () => rows) },
      serverSetting: { findUnique: vi.fn(async () => (value === undefined ? null : { value })) },
    };
    return { svc: new ServerStatusService(prisma as unknown as PrismaService, config), prisma };
  }

  it('truy vấn thông báo đang hiển thị: isActive, chưa kết thúc, priority rồi createdAt giảm dần, tối đa 10', async () => {
    const { svc, prisma } = serviceWith({ version: '1.0', content: 'x' }, [row(9, 'MAINTENANCE')]);
    const status = await svc.getPublicStatus(NOW);
    expect(prisma.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { isActive: true, OR: [{ endsAt: null }, { endsAt: { gt: NOW } }] },
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        take: MAX_PUBLIC_ANNOUNCEMENTS,
      }),
    );
    expect(status.maintenance.active).toBe(true);
    expect(status.minClientVersion).toBe('0.2.0');
    expect(svc.isMaintenanceMode()).toBe(true);
  });

  it('điều khoản: { version, contentMarkdown }; thiếu hoặc sai dạng → lỗi cấu hình', async () => {
    expect(await serviceWith({ version: '1.0', content: '# Điều khoản' }).svc.getTerms()).toEqual({
      version: '1.0',
      contentMarkdown: '# Điều khoản',
    });
    expect(await serviceWith({ version: '2.1', content: '' }).svc.currentTermsVersion()).toBe('2.1');
    await expect(serviceWith(undefined).svc.getTerms()).rejects.toBeInstanceOf(TermsSettingMissingError);
    await expect(serviceWith({ version: 1 }).svc.getTerms()).rejects.toBeInstanceOf(TermsSettingMissingError);
  });
});

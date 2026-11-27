// Seed 3 thông báo theo DATABASE.md mục 11.2 (2 đang bật, 1 đã tắt để kiểm bộ lọc `isActive`).
// `id` cố định để upsert; `update: {}` nên chạy lại không ghi đè chỉnh sửa và không nhân đôi.
import type { Prisma, PrismaClient } from '@prisma/client';

export const SEED_ANNOUNCEMENT_IDS = {
  festival: '00000000-0000-4000-8000-000000000101',
  maintenance: '00000000-0000-4000-8000-000000000102',
  ended: '00000000-0000-4000-8000-000000000103',
} as const;

const FESTIVAL_DAYS = 30;
const DAY_MS = 86_400_000;

export type SeedAnnouncement = Prisma.AnnouncementCreateInput & { id: string };

export function buildSeedAnnouncements(now: Date): SeedAnnouncement[] {
  return [
    {
      id: SEED_ANNOUNCEMENT_IDS.festival,
      kind: 'EVENT',
      title: 'Lễ hội Bình Minh',
      body: 'Chào mừng đến Dragon World! Tuần đầu ra mắt: khám phá Làng Bình Minh và Đồng Cỏ Gió cùng bạn bè.',
      priority: 10,
      isActive: true,
      startsAt: now,
      endsAt: new Date(now.getTime() + FESTIVAL_DAYS * DAY_MS),
    },
    {
      id: SEED_ANNOUNCEMENT_IDS.maintenance,
      kind: 'MAINTENANCE',
      title: 'Bảo trì định kỳ',
      body: 'Máy chủ bảo trì định kỳ 02:00–03:00 thứ Hai hằng tuần. Vui lòng thoát game trước giờ bảo trì.',
      priority: 5,
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
    {
      id: SEED_ANNOUNCEMENT_IDS.ended,
      kind: 'EVENT',
      title: 'Sự kiện đã kết thúc',
      body: 'Bản ghi mẫu đã tắt, dùng để kiểm bộ lọc isActive.',
      priority: 0,
      isActive: false,
      startsAt: null,
      endsAt: null,
    },
  ];
}

export async function seedAnnouncements(prisma: Pick<PrismaClient, 'announcement'>, now = new Date()): Promise<void> {
  for (const row of buildSeedAnnouncements(now)) {
    await prisma.announcement.upsert({ where: { id: row.id }, create: row, update: {} });
  }
}

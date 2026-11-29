// Dựng payload `GET /api/public/status` và `GET /api/public/terms` (PROTOCOL.md mục 10.3, 10.5; DATABASE.md mục 11.1,
// 11.2). Hàm thuần: service đọc DB rồi gọi các hàm này, nên phần ánh xạ được unit test mà không cần DB.
import { type AnnouncementDto, PROTOCOL_VERSION, type PublicStatusResponse, TERMS_VERSION_MAX_LEN } from '@dw/shared';
import type { Announcement, Prisma } from '@prisma/client';
import { z } from 'zod';

/** Tối đa số thông báo trả về (DATABASE.md mục 11.2). */
export const MAX_PUBLIC_ANNOUNCEMENTS = 10;

/** Key duy nhất của `server_settings` ở GĐ1 (D-14, D-31). */
export const TERMS_SETTING_KEY = 'terms';

export const ANNOUNCEMENT_SELECT = {
  id: true,
  kind: true,
  title: true,
  body: true,
  startsAt: true,
  endsAt: true,
} as const satisfies Prisma.AnnouncementSelect;

export type AnnouncementRow = Pick<Announcement, keyof typeof ANNOUNCEMENT_SELECT>;

/**
 * Điều kiện "đang hiển thị": `isActive` và chưa kết thúc (`endsAt IS NULL OR endsAt > now`). `startsAt` chỉ là khung
 * thời gian thông báo nói tới, nên thông báo sắp diễn ra vẫn hiển thị (DATABASE.md mục 11.2).
 */
export function visibleAnnouncementsWhere(now: Date): Prisma.AnnouncementWhereInput {
  return { isActive: true, OR: [{ endsAt: null }, { endsAt: { gt: now } }] };
}

/** priority giảm dần, rồi createdAt giảm dần; `id` chỉ để thứ tự luôn xác định khi trùng hai cột trên. */
export const VISIBLE_ANNOUNCEMENTS_ORDER: Prisma.AnnouncementOrderByWithRelationInput[] = [
  { priority: 'desc' },
  { createdAt: 'desc' },
  { id: 'asc' },
];

const toIso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

/** `body` là văn bản thuần, client luôn render dạng text (PROTOCOL.md mục 10.3). */
export function toAnnouncementDto(row: AnnouncementRow): AnnouncementDto {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    startsAt: toIso(row.startsAt),
    endsAt: toIso(row.endsAt),
  };
}

export interface PublicStatusInput {
  maintenanceMode: boolean;
  /** Thông báo đang hiển thị, đã sắp đúng thứ tự và cắt còn tối đa MAX_PUBLIC_ANNOUNCEMENTS dòng. */
  announcements: readonly AnnouncementRow[];
  now: Date;
  minClientVersion: string;
}

/**
 * `maintenance.active` = MAINTENANCE_MODE; `message`/`startsAt`/`endsAt` lấy từ thông báo `MAINTENANCE` đang hiển thị
 * có priority cao nhất (phần tử MAINTENANCE đầu tiên vì danh sách đã sắp priority giảm dần). `message` = `body`.
 */
export function buildPublicStatus(input: PublicStatusInput): PublicStatusResponse {
  const announcements = input.announcements.slice(0, MAX_PUBLIC_ANNOUNCEMENTS).map(toAnnouncementDto);
  const notice = announcements.find((a) => a.kind === 'MAINTENANCE');
  return {
    maintenance: {
      active: input.maintenanceMode,
      message: notice?.body ?? null,
      startsAt: notice?.startsAt ?? null,
      endsAt: notice?.endsAt ?? null,
    },
    announcements,
    serverTime: input.now.getTime(),
    protocolVersion: PROTOCOL_VERSION,
    minClientVersion: input.minClientVersion,
  };
}

/** Giá trị JSON của `server_settings['terms']` = `{ version, content }` (DATABASE.md mục 11.1). */
export const TermsSettingSchema = z.object({
  version: z.string().min(1).max(TERMS_VERSION_MAX_LEN),
  content: z.string(),
});
export type TermsSetting = z.output<typeof TermsSettingSchema>;

// Thông báo đang hiệu lực gửi qua `system:notice` ở lần kích hoạt đầu của kết nối `resumed: false` (A-203,
// PROTOCOL.md mục 2.7, 5.14): MAINTENANCE → `maintenance`, EVENT → `event`; text `{title}: {body}`; không đặt ttlMs.
import type { AnnouncementDto, SystemNoticePayload } from '@dw/shared';

export function toWelcomeNotices(announcements: readonly AnnouncementDto[]): SystemNoticePayload[] {
  return announcements.map((a) => ({
    kind: a.kind === 'MAINTENANCE' ? 'maintenance' : 'event',
    text: `${a.title}: ${a.body}`,
  }));
}

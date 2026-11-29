// Khung thông báo bảo trì và sự kiện trên màn đăng nhập, dữ liệu từ GET /api/public/status (D-14, NT1-12).
// `title`/`body` là văn bản thuần của server: render dạng text node, HTML hiện nguyên dạng chữ. Rỗng → không vẽ gì.
import type { AnnouncementDto } from '@dw/shared';
import { format, formatDateTime } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { useStatusStore } from '../../state/hooks';

function TimeRange({ startsAt, endsAt }: { startsAt: string | null; endsAt: string | null }) {
  const from = startsAt !== null ? formatDateTime(startsAt) : null;
  const until = endsAt !== null ? formatDateTime(endsAt) : null;
  if (from === null && until === null) return null;
  return (
    <p className="dw-announcement-time">
      {[
        from !== null ? format(vi.announcements.from, { time: from }) : null,
        until !== null ? format(vi.announcements.until, { time: until }) : null,
      ]
        .filter((part) => part !== null)
        .join(' · ')}
    </p>
  );
}

function AnnouncementItem({ item }: { item: AnnouncementDto }) {
  return (
    <li className={`dw-announcement dw-announcement-${item.kind.toLowerCase()}`} data-testid="login-announcement">
      <p className="dw-announcement-title">{item.title}</p>
      <p className="dw-announcement-body">{item.body}</p>
      <TimeRange startsAt={item.startsAt} endsAt={item.endsAt} />
    </li>
  );
}

export function AnnouncementsPanel() {
  const status = useStatusStore((s) => s.status);
  if (status === null) return null;
  const maintenanceItems = status.announcements.filter((a) => a.kind === 'MAINTENANCE');
  const events = status.announcements.filter((a) => a.kind === 'EVENT');
  const active = status.maintenance.active;
  return (
    <>
      {(active || maintenanceItems.length > 0) && (
        <section className="dw-notice dw-notice-maintenance" data-testid="system-notice" aria-live="polite">
          <h2 className="dw-notice-title">
            {active ? vi.announcements.maintenanceActive : vi.announcements.maintenanceTitle}
          </h2>
          {active && status.maintenance.message !== null && (
            <p className="dw-announcement-body">{status.maintenance.message}</p>
          )}
          {maintenanceItems.length > 0 && (
            <ul className="dw-announcement-list">
              {maintenanceItems.map((item) => (
                <AnnouncementItem key={item.id} item={item} />
              ))}
            </ul>
          )}
        </section>
      )}
      {events.length > 0 && (
        <section className="dw-notice dw-notice-event" data-testid="login-events">
          <h2 className="dw-notice-title">{vi.announcements.eventTitle}</h2>
          <ul className="dw-announcement-list">
            {events.map((item) => (
              <AnnouncementItem key={item.id} item={item} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

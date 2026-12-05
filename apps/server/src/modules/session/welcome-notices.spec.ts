// A-203: thông báo đang hiệu lực → system:notice.
import type { AnnouncementDto } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { toWelcomeNotices } from './welcome-notices';

const dto = (kind: AnnouncementDto['kind'], title: string, body: string): AnnouncementDto => ({
  id: 'a',
  kind,
  title,
  body,
  startsAt: null,
  endsAt: null,
});

describe('toWelcomeNotices', () => {
  it('MAINTENANCE → maintenance, EVENT → event, text "{title}: {body}", không có ttlMs', () => {
    expect(
      toWelcomeNotices([dto('MAINTENANCE', 'Bảo trì', 'Tối nay 22h'), dto('EVENT', 'Lễ hội', 'Nhân đôi EXP')]),
    ).toEqual([
      { kind: 'maintenance', text: 'Bảo trì: Tối nay 22h' },
      { kind: 'event', text: 'Lễ hội: Nhân đôi EXP' },
    ]);
    expect(toWelcomeNotices([])).toEqual([]);
  });
});

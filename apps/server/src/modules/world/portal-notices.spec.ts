import type { SystemNoticePayload } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { notifyPortal, portalFullNotice, portalLevelNotice } from './portal-notices';

describe('cảnh báo cổng (D-38, A-203)', () => {
  it('chưa đủ cấp: câu cố định, warning, ttl 4000', () => {
    expect(portalLevelNotice(10, 'Đồng Cỏ Gió')).toEqual({
      kind: 'warning',
      text: 'Cần đạt cấp 10 để vào Đồng Cỏ Gió',
      ttlMs: 4_000,
    });
  });

  it('map đích đầy', () => {
    expect(portalFullNotice('Đồng Cỏ Gió')).toEqual({
      kind: 'warning',
      text: 'Đồng Cỏ Gió đang đầy, hãy thử lại sau',
      ttlMs: 4_000,
    });
  });

  it('notifyPortal xếp tối đa 1 thông báo mỗi 1000 ms', () => {
    const e = { pendingNotices: [] as SystemNoticePayload[], lastPortalNoticeAt: Number.NEGATIVE_INFINITY };
    const n = portalFullNotice('X');
    expect(notifyPortal(e, n, 5_000)).toBe(true);
    expect(notifyPortal(e, n, 5_050)).toBe(false);
    expect(notifyPortal(e, n, 5_999)).toBe(false);
    expect(notifyPortal(e, n, 6_000)).toBe(true);
    expect(e.pendingNotices).toEqual([n, n]);
    expect(e.lastPortalNoticeAt).toBe(6_000);
  });
});

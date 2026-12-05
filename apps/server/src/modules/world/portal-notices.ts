// Cảnh báo cổng gửi qua `system:notice` (D-38, PROTOCOL.md mục 5.14): server soạn sẵn tiếng Việt, client hiển thị
// nguyên văn (A-15); `ttlMs` = PORTAL_NOTICE_TTL_MS (A-203). Thông báo nằm trong `pendingNotices` tới bước gửi của tick.
import type { SystemNoticePayload } from '@dw/shared';
import type { PlayerEntity } from './player-entity';
import { shouldNotify } from './portal-rules';
import { PORTAL_NOTICE_TTL_MS } from './world.constants';

/** Chưa đủ cấp vào map đích. */
export function portalLevelNotice(minLevel: number, mapDisplayName: string): SystemNoticePayload {
  return { kind: 'warning', text: `Cần đạt cấp ${minLevel} để vào ${mapDisplayName}`, ttlMs: PORTAL_NOTICE_TTL_MS };
}

/** Map đích đã đủ MAX_INSTANCES_PER_MAP khu và khu nào cũng đầy. */
export function portalFullNotice(mapDisplayName: string): SystemNoticePayload {
  return { kind: 'warning', text: `${mapDisplayName} đang đầy, hãy thử lại sau`, ttlMs: PORTAL_NOTICE_TTL_MS };
}

/** Xếp cảnh báo chờ gửi nếu đã qua khoảng chặn (≤ 1 lần/PORTAL_COOLDOWN_MS); trả true khi đã xếp. */
export function notifyPortal(
  e: Pick<PlayerEntity, 'pendingNotices' | 'lastPortalNoticeAt'>,
  notice: SystemNoticePayload,
  nowMs: number,
): boolean {
  if (!shouldNotify(e.lastPortalNoticeAt, nowMs)) return false;
  e.pendingNotices.push(notice);
  e.lastPortalNoticeAt = nowMs;
  return true;
}

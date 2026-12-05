// Toast `system:notice` của màn Game (MASTER_SPEC Phần 17 dòng 14, PROTOCOL.md mục 5.14, C10.4): mỗi toast một phần
// tử `system-notice` (`role="status"`, `data-kind`), chữ hiển thị nguyên văn như server gửi (A-15), tối đa 3 cái,
// tự ẩn ở `expiresAt` (mặc định 5000 ms hoặc `ttlMs`) bằng `prune`. Nằm giữa phía trên, không chặn thao tác
// (`pointer-events: none`). `kind` lạ (server mới hơn) hiển thị như `info`. M4 thêm `reconnect-overlay`,
// `kicked-dialog` vào thư mục này.
import type { SystemNoticeKind } from '@dw/shared';
import { useEffect } from 'react';
import { useSystemNoticeStore } from '../../state/hooks';
import { NOTICE_MAX_VISIBLE, systemNoticeStore, type ToastItem } from '../../state/system-notice-store';
import './system-notice.css';

const KNOWN_KINDS: readonly SystemNoticeKind[] = ['info', 'warning', 'maintenance', 'event'];

/** Kiểu hiển thị của toast: `kind` lạ → `info` (PROTOCOL.md mục 13). */
export function toastKind(kind: string): SystemNoticeKind {
  return KNOWN_KINDS.find((k) => k === kind) ?? 'info';
}

/** Hẹn `prune` đúng lúc toast sớm nhất hết hạn; `now` lấy cùng đồng hồ `Date.now()` với lúc `push` (game-session). */
function useAutoDismiss(items: readonly ToastItem[]): void {
  useEffect(() => {
    if (items.length === 0) return undefined;
    const earliest = Math.min(...items.map((t) => t.expiresAt));
    const timer = setTimeout(
      () => {
        // ít nhất `earliest`: đồng hồ lệch vài ms so với bộ hẹn giờ vẫn chắc chắn bỏ được toast tới hạn
        systemNoticeStore.getState().prune(Math.max(Date.now(), earliest));
      },
      Math.max(0, earliest - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [items]);
}

export function SystemNoticeToasts() {
  const items = useSystemNoticeStore((s) => s.items);
  useAutoDismiss(items);
  if (items.length === 0) return null;
  return (
    <div className="dw-toasts">
      {items.slice(-NOTICE_MAX_VISIBLE).map((t) => {
        const kind = toastKind(t.kind);
        return (
          <div
            key={t.id}
            className={`dw-toast dw-toast-${kind}`}
            role="status"
            data-testid="system-notice"
            data-kind={kind}
          >
            {t.text}
          </div>
        );
      })}
    </div>
  );
}

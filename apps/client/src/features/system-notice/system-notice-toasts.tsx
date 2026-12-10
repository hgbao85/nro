// Toast `system:notice` của màn Game (MASTER_SPEC Phần 17 dòng 14, PROTOCOL.md mục 5.14, C10.4): mỗi toast một phần
// tử `system-notice` (`role="status"`, `data-kind`), chữ hiển thị nguyên văn như server gửi (A-15), tối đa 3 cái.
// Nằm giữa phía trên, không chặn thao tác (`pointer-events: none`). `kind` lạ (server mới hơn) hiển thị như `info`.
// Hai bố cục (QA-P1-11, A-351): màn đủ cao xếp chồng mọi toast; màn thấp (use-compact-toasts.ts) hiện từng toast gọn, các toast
// sau xếp hàng. Mỗi toast hiện đủ thời gian của nó (mặc định 5000 ms hoặc `ttlMs`) tính từ lúc thực sự hiện
// (toast-schedule.ts), rồi bị gỡ khỏi store bằng `dismiss`. Cùng thư mục: lớp phủ mất kết nối (reconnect-overlay.tsx)
// và hộp thoại bị ngắt (kicked-dialog.tsx).
import type { SystemNoticeKind } from '@dw/shared';
import { useEffect, useMemo, useRef } from 'react';
import { useSystemNoticeStore } from '../../state/hooks';
import { systemNoticeStore, type ToastItem } from '../../state/system-notice-store';
import {
  EMPTY_SCHEDULE,
  expiredToastIds,
  nextDeadline,
  syncSchedule,
  visibleToasts,
  type ToastSchedule,
} from './toast-schedule';
import { useCompactToasts } from './use-compact-toasts';
import './system-notice.css';

const KNOWN_KINDS: readonly SystemNoticeKind[] = ['info', 'warning', 'maintenance', 'event'];

/** Kiểu hiển thị của toast: `kind` lạ → `info` (PROTOCOL.md mục 13). */
export function toastKind(kind: string): SystemNoticeKind {
  return KNOWN_KINDS.find((k) => k === kind) ?? 'info';
}

/**
 * Toast đang hiện theo bố cục, và hẹn `dismiss` đúng lúc toast đang hiện sớm nhất tới hạn. Lịch (lúc bắt đầu hiện của
 * từng toast) giữ trong ref, cập nhật ngay trong render: `syncSchedule` không đổi gì khi gọi lại với cùng dữ liệu.
 */
function useToastQueue(items: readonly ToastItem[], compact: boolean): readonly ToastItem[] {
  const scheduleRef = useRef<ToastSchedule>(EMPTY_SCHEDULE);
  const visible = useMemo(() => visibleToasts(items, compact), [items, compact]);
  scheduleRef.current = syncSchedule(scheduleRef.current, items, visible, Date.now());
  const deadline = nextDeadline(scheduleRef.current, visible);
  useEffect(() => {
    if (deadline === null) return undefined;
    const timer = setTimeout(
      () => {
        // ít nhất `deadline`: đồng hồ lệch vài ms so với bộ hẹn giờ vẫn chắc chắn bỏ được toast tới hạn
        const now = Math.max(Date.now(), deadline);
        for (const id of expiredToastIds(scheduleRef.current, visible, now)) systemNoticeStore.getState().dismiss(id);
      },
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline, visible]);
  return visible;
}

export function SystemNoticeToasts() {
  const items = useSystemNoticeStore((s) => s.items);
  const compact = useCompactToasts();
  const visible = useToastQueue(items, compact);
  if (visible.length === 0) return null;
  return (
    <div className={compact ? 'dw-toasts dw-toasts-compact' : 'dw-toasts'}>
      {visible.map((t) => {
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

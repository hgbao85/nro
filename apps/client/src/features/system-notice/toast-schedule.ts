// Lịch hiện toast `system:notice` (QA-P1-11, A-268, A-351): mỗi toast được hiện đủ thời gian của nó tính từ lúc nó THỰC SỰ
// hiện. Thời gian hiện = `expiresAt` − lúc client thấy toast lần đầu (mặc định 5000 ms, hoặc `ttlMs`). Hai bố cục:
// - xếp chồng (màn đủ cao): mọi toast (tối đa 3) hiện ngay nên hạn trùng `expiresAt`, như trước;
// - gọn (màn thấp, `compact`): chỉ toast cũ nhất hiện, các toast sau xếp hàng và chỉ bắt đầu đếm khi tới lượt.
// Toast đã bắt đầu hiện thì hạn không lùi lại, kể cả khi đổi bố cục (xoay máy, đổi cỡ cửa sổ). Hàm thuần, không đọc
// đồng hồ: `now` do component truyền vào (cùng đồng hồ `Date.now()` với lúc `push`, game-session).
import { NOTICE_MAX_VISIBLE, type ToastItem } from '../../state/system-notice-store';

export interface ToastSlot {
  /** Thời gian hiện (ms). */
  readonly ttlMs: number;
  /** Lúc bắt đầu hiện; null khi còn xếp hàng. */
  readonly shownAt: number | null;
}

export type ToastSchedule = ReadonlyMap<number, ToastSlot>;

export const EMPTY_SCHEDULE: ToastSchedule = new Map();

/** Toast đang hiện: bố cục gọn chỉ cái cũ nhất, bố cục chồng tối đa `NOTICE_MAX_VISIBLE` cái mới nhất. */
export function visibleToasts(items: readonly ToastItem[], compact: boolean): readonly ToastItem[] {
  return compact ? items.slice(0, 1) : items.slice(-NOTICE_MAX_VISIBLE);
}

/**
 * Đồng bộ lịch với danh sách toast: thêm toast mới (thời gian hiện = `expiresAt − now`), bỏ toast đã mất, đánh dấu
 * toast đang hiện lần đầu. Không có gì đổi thì trả lại đúng `prev` (gọi lại nhiều lần trong một lượt render vẫn đúng).
 */
export function syncSchedule(
  prev: ToastSchedule,
  items: readonly ToastItem[],
  visible: readonly ToastItem[],
  now: number,
): ToastSchedule {
  const next = new Map<number, ToastSlot>();
  let changed = prev.size !== items.length;
  for (const item of items) {
    const old = prev.get(item.id);
    let slot = old ?? { ttlMs: Math.max(0, item.expiresAt - now), shownAt: null };
    if (slot.shownAt === null && visible.includes(item)) slot = { ...slot, shownAt: now };
    if (slot !== old) changed = true;
    next.set(item.id, slot);
  }
  return changed ? next : prev;
}

/** Hạn của toast (lúc phải ẩn); null khi chưa hiện. */
export function deadlineOf(slot: ToastSlot | undefined): number | null {
  return slot === undefined || slot.shownAt === null ? null : slot.shownAt + slot.ttlMs;
}

/** Hạn sớm nhất trong các toast đang hiện; null khi không có. */
export function nextDeadline(schedule: ToastSchedule, visible: readonly ToastItem[]): number | null {
  let earliest: number | null = null;
  for (const t of visible) {
    const d = deadlineOf(schedule.get(t.id));
    if (d !== null && (earliest === null || d < earliest)) earliest = d;
  }
  return earliest;
}

/** id các toast đang hiện đã tới hạn ở `now`. */
export function expiredToastIds(schedule: ToastSchedule, visible: readonly ToastItem[], now: number): number[] {
  return visible
    .filter((t) => {
      const d = deadlineOf(schedule.get(t.id));
      return d !== null && d <= now;
    })
    .map((t) => t.id);
}

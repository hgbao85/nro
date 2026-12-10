// Lịch hiện toast (QA-P1-11, A-351): bố cục chồng giữ hạn `expiresAt` như trước; bố cục gọn hiện từng toast, toast xếp hàng
// chỉ bắt đầu đếm khi tới lượt và vẫn được hiện đủ thời gian của nó; đã hiện thì hạn không lùi khi đổi bố cục.
import { describe, expect, it } from 'vitest';
import type { ToastItem } from '../../state/system-notice-store';
import {
  EMPTY_SCHEDULE,
  deadlineOf,
  expiredToastIds,
  nextDeadline,
  syncSchedule,
  visibleToasts,
  type ToastSchedule,
} from './toast-schedule';

const T0 = 1_000_000;

function toast(id: number, expiresAt: number): ToastItem {
  return { id, kind: 'info', text: `Tin ${id}`, expiresAt };
}

/** Một lượt render: toast đang hiện theo bố cục + lịch sau khi đồng bộ. */
function step(prev: ToastSchedule, items: readonly ToastItem[], compact: boolean, now: number) {
  const visible = visibleToasts(items, compact);
  const schedule = syncSchedule(prev, items, visible, now);
  return { visible, schedule, deadline: nextDeadline(schedule, visible) };
}

describe('visibleToasts', () => {
  const items = [toast(1, T0), toast(2, T0), toast(3, T0), toast(4, T0)];

  it('bố cục chồng: tối đa 3 toast mới nhất; bố cục gọn: chỉ toast cũ nhất', () => {
    expect(visibleToasts(items, false).map((t) => t.id)).toEqual([2, 3, 4]);
    expect(visibleToasts(items, true).map((t) => t.id)).toEqual([1]);
    expect(visibleToasts([], true)).toEqual([]);
  });
});

describe('syncSchedule', () => {
  it('bố cục chồng: mọi toast hiện ngay, hạn trùng expiresAt', () => {
    const items = [toast(1, T0 + 4000), toast(2, T0 + 5000)];
    const { schedule, deadline } = step(EMPTY_SCHEDULE, items, false, T0);
    expect(deadlineOf(schedule.get(1))).toBe(T0 + 4000);
    expect(deadlineOf(schedule.get(2))).toBe(T0 + 5000);
    expect(deadline).toBe(T0 + 4000);
  });

  it('bố cục gọn: toast sau xếp hàng (chưa đếm), tới lượt thì được hiện đủ thời gian của nó', () => {
    const items = [toast(1, T0 + 5000), toast(2, T0 + 3000)];
    const first = step(EMPTY_SCHEDULE, items, true, T0);
    expect(first.visible.map((t) => t.id)).toEqual([1]);
    expect(first.schedule.get(2)).toEqual({ ttlMs: 3000, shownAt: null });
    expect(first.deadline).toBe(T0 + 5000);
    expect(expiredToastIds(first.schedule, first.visible, T0 + 4999)).toEqual([]);
    expect(expiredToastIds(first.schedule, first.visible, T0 + 5000)).toEqual([1]);

    // Toast 1 bị gỡ lúc T0 + 5000: toast 2 hiện từ lúc đó, đủ 3000 ms dù expiresAt gốc đã qua.
    const second = step(first.schedule, [toast(2, T0 + 3000)], true, T0 + 5000);
    expect(second.visible.map((t) => t.id)).toEqual([2]);
    expect(second.deadline).toBe(T0 + 8000);
    expect(second.schedule.has(1)).toBe(false);
  });

  it('gọi lại với cùng dữ liệu (render lại, StrictMode) thì trả đúng lịch cũ, không dời lúc bắt đầu hiện', () => {
    const items = [toast(1, T0 + 5000), toast(2, T0 + 5000)];
    const first = step(EMPTY_SCHEDULE, items, true, T0);
    const again = step(first.schedule, items, true, T0 + 1200);
    expect(again.schedule).toBe(first.schedule);
    expect(again.deadline).toBe(T0 + 5000);
  });

  it('đổi bố cục: toast đang chờ hiện từ lúc đổi; toast đã hiện giữ hạn cũ', () => {
    const items = [toast(1, T0 + 5000), toast(2, T0 + 5000)];
    const compact = step(EMPTY_SCHEDULE, items, true, T0);
    const stacked = step(compact.schedule, items, false, T0 + 2000);
    expect(stacked.visible.map((t) => t.id)).toEqual([1, 2]);
    expect(deadlineOf(stacked.schedule.get(1))).toBe(T0 + 5000);
    expect(deadlineOf(stacked.schedule.get(2))).toBe(T0 + 7000);

    // Về lại bố cục gọn: toast 2 đã bắt đầu hiện nên hạn không lùi (gỡ ngay khi tới lượt nếu đã quá hạn).
    const back = step(stacked.schedule, [toast(2, T0 + 5000)], true, T0 + 8000);
    expect(expiredToastIds(back.schedule, back.visible, T0 + 8000)).toEqual([2]);
  });

  it('toast đã quá hạn khi client mới thấy: thời gian hiện 0, tới hạn ngay', () => {
    const { schedule, visible } = step(EMPTY_SCHEDULE, [toast(1, T0 - 10)], true, T0);
    expect(schedule.get(1)).toEqual({ ttlMs: 0, shownAt: T0 });
    expect(expiredToastIds(schedule, visible, T0)).toEqual([1]);
  });

  it('không còn toast nào: lịch rỗng, không có hạn', () => {
    const first = step(EMPTY_SCHEDULE, [toast(1, T0 + 5000)], false, T0);
    const empty = step(first.schedule, [], false, T0 + 5000);
    expect(empty.schedule.size).toBe(0);
    expect(empty.deadline).toBeNull();
    expect(deadlineOf(undefined)).toBeNull();
  });
});

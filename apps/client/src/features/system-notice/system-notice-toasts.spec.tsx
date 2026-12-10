// @vitest-environment jsdom
// Toast `system:notice` (PROTOCOL.md mục 5.14, A-15, A-93): chữ nguyên văn (không diễn giải HTML), `role="status"`,
// `data-kind` (kind lạ → info), tối đa 3, tự ẩn đúng lúc hết `ttlMs` (mặc định 5000 ms). Màn thấp (QA-P1-11, A-351): bố cục
// gọn hiện từng toast, toast sau xếp hàng và vẫn được hiện đủ thời gian của nó.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { systemNoticeStore } from '../../state/system-notice-store';
import { SystemNoticeToasts, toastKind } from './system-notice-toasts';
import { COMPACT_TOASTS_QUERY } from './use-compact-toasts';

const notices = () => systemNoticeStore.getState();
const visibleTexts = () => screen.queryAllByTestId('system-notice').map((t) => t.textContent);

/** `matchMedia` giả: chỉ `COMPACT_TOASTS_QUERY` khớp theo `compact`; `set` đổi giá trị và phát `change`. */
function stubViewport(compact: boolean): { set(next: boolean): void } {
  let matches = compact;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === COMPACT_TOASTS_QUERY && matches;
    },
    media: query,
    addEventListener: (_type: string, cb: () => void) => listeners.add(cb),
    removeEventListener: (_type: string, cb: () => void) => listeners.delete(cb),
  }));
  return {
    set(next) {
      matches = next;
      for (const cb of [...listeners]) cb();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  notices().reset();
});

afterEach(() => {
  cleanup();
  notices().reset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('SystemNoticeToasts', () => {
  it('không có toast thì không render gì', () => {
    render(<SystemNoticeToasts />);
    expect(screen.queryByTestId('system-notice')).toBeNull();
  });

  it('hiển thị nguyên văn, role status, data-kind; kind lạ hiển thị như info', () => {
    render(<SystemNoticeToasts />);
    const verbatim = 'Bảo trì lúc 22:00 <b>đúng giờ</b> & "nhanh"';
    act(() => {
      notices().push({ kind: 'maintenance', text: verbatim }, Date.now());
      notices().push({ kind: 'promo' as 'info', text: 'Sự kiện mới' }, Date.now());
    });
    const toasts = screen.getAllByTestId('system-notice');
    expect(toasts).toHaveLength(2);
    expect(toasts[0]?.textContent).toBe(verbatim);
    expect(toasts[0]?.querySelector('b')).toBeNull();
    expect(toasts[0]?.getAttribute('role')).toBe('status');
    expect(toasts[0]?.getAttribute('data-kind')).toBe('maintenance');
    expect(toasts[1]?.getAttribute('data-kind')).toBe('info');
  });

  it('tối đa 3 toast, bỏ cái cũ nhất', () => {
    render(<SystemNoticeToasts />);
    act(() => {
      for (const n of [1, 2, 3, 4]) notices().push({ kind: 'info', text: `Tin ${n}` }, Date.now());
    });
    expect(screen.getAllByTestId('system-notice').map((t) => t.textContent)).toEqual(['Tin 2', 'Tin 3', 'Tin 4']);
  });

  it('tự ẩn đúng lúc hết ttlMs (mặc định 5000 ms), từng cái theo hạn riêng', () => {
    render(<SystemNoticeToasts />);
    act(() => {
      notices().push({ kind: 'warning', text: 'Ngắn', ttlMs: 4000 }, Date.now());
      notices().push({ kind: 'info', text: 'Mặc định' }, Date.now());
    });
    act(() => vi.advanceTimersByTime(3999));
    expect(screen.getAllByTestId('system-notice')).toHaveLength(2);
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getAllByTestId('system-notice').map((t) => t.textContent)).toEqual(['Mặc định']);
    act(() => vi.advanceTimersByTime(999));
    expect(screen.getAllByTestId('system-notice')).toHaveLength(1);
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByTestId('system-notice')).toBeNull();
  });

  it('toastKind: 4 kind đã biết giữ nguyên, còn lại → info', () => {
    for (const kind of ['info', 'warning', 'maintenance', 'event']) expect(toastKind(kind)).toBe(kind);
    expect(toastKind('promo')).toBe('info');
    expect(toastKind('')).toBe('info');
  });
});

describe('SystemNoticeToasts trên màn thấp (bố cục gọn)', () => {
  it('mỗi lúc một toast; toast sau hiện khi toast trước hết hạn và được đủ 5000 ms của nó', () => {
    stubViewport(true);
    const { container } = render(<SystemNoticeToasts />);
    act(() => {
      notices().push({ kind: 'event', text: 'Lễ hội' }, Date.now());
      notices().push({ kind: 'maintenance', text: 'Bảo trì' }, Date.now());
    });
    expect(visibleTexts()).toEqual(['Lễ hội']);
    expect(container.querySelector('.dw-toasts-compact')).not.toBeNull();
    expect(screen.getByTestId('system-notice').getAttribute('role')).toBe('status');
    act(() => vi.advanceTimersByTime(4999));
    expect(visibleTexts()).toEqual(['Lễ hội']);
    act(() => vi.advanceTimersByTime(1));
    expect(visibleTexts()).toEqual(['Bảo trì']);
    expect(screen.getByTestId('system-notice').getAttribute('data-kind')).toBe('maintenance');
    act(() => vi.advanceTimersByTime(4999));
    expect(visibleTexts()).toEqual(['Bảo trì']);
    act(() => vi.advanceTimersByTime(1));
    expect(visibleTexts()).toEqual([]);
  });

  it('ttlMs riêng của từng toast tính từ lúc tới lượt', () => {
    stubViewport(true);
    render(<SystemNoticeToasts />);
    act(() => {
      notices().push({ kind: 'warning', text: 'Cổng', ttlMs: 2000 }, Date.now());
      notices().push({ kind: 'info', text: 'Tin', ttlMs: 3000 }, Date.now());
    });
    act(() => vi.advanceTimersByTime(2000));
    expect(visibleTexts()).toEqual(['Tin']);
    act(() => vi.advanceTimersByTime(2999));
    expect(visibleTexts()).toEqual(['Tin']);
    act(() => vi.advanceTimersByTime(1));
    expect(visibleTexts()).toEqual([]);
  });

  it('đổi cỡ màn: thấp → cao hiện cả hàng chờ (bố cục chồng), cao → thấp còn một', () => {
    const viewport = stubViewport(true);
    const { container } = render(<SystemNoticeToasts />);
    act(() => {
      notices().push({ kind: 'info', text: 'Một' }, Date.now());
      notices().push({ kind: 'info', text: 'Hai' }, Date.now());
    });
    act(() => vi.advanceTimersByTime(1000));
    act(() => viewport.set(false));
    expect(visibleTexts()).toEqual(['Một', 'Hai']);
    expect(container.querySelector('.dw-toasts-compact')).toBeNull();
    act(() => viewport.set(true));
    expect(visibleTexts()).toEqual(['Một']);
    // "Một" hiện từ 0 → hết ở 5000; "Hai" bắt đầu hiện ở 1000 (lúc đổi sang bố cục chồng) → hết ở 6000.
    act(() => vi.advanceTimersByTime(4000));
    expect(visibleTexts()).toEqual(['Hai']);
    act(() => vi.advanceTimersByTime(1000));
    expect(visibleTexts()).toEqual([]);
  });
});

// @vitest-environment jsdom
// Toast `system:notice` (PROTOCOL.md mục 5.14, A-15, A-93): chữ nguyên văn (không diễn giải HTML), `role="status"`,
// `data-kind` (kind lạ → info), tối đa 3, tự ẩn đúng lúc hết `ttlMs` (mặc định 5000 ms).
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { systemNoticeStore } from '../../state/system-notice-store';
import { SystemNoticeToasts, toastKind } from './system-notice-toasts';

const notices = () => systemNoticeStore.getState();

beforeEach(() => {
  vi.useFakeTimers();
  notices().reset();
});

afterEach(() => {
  cleanup();
  notices().reset();
  vi.useRealTimers();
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

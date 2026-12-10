// @vitest-environment jsdom
// Dòng thông báo của khung chat (C5.1, PROTOCOL.md mục 5.5 "hiện đếm ngược"): `role="status"`, `data-code`,
// `data-until`; RATE_LIMITED đếm ngược từng giây (ceil) và tự xoá đúng lúc hết hạn, sửa chữ không xoá đếm ngược;
// hạn đã qua lúc khung thu gọn thì không hiện "0 giây"; không có thông báo thì không còn bộ hẹn giờ nào.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatStore } from '../../state/chat-store';
import { ChatNoticeLine } from './chat-notice';
import { resetStores } from './testing/chat-fixtures';

const chat = () => chatStore.getState();
const notice = () => screen.getByTestId('chat-notice');

beforeEach(() => {
  vi.useFakeTimers();
  resetStores();
});

afterEach(() => {
  cleanup();
  resetStores();
  vi.useRealTimers();
});

describe('ChatNoticeLine', () => {
  it('không có thông báo: phần tử status rỗng, không data-code, không hẹn giờ', () => {
    render(<ChatNoticeLine />);
    expect(notice().getAttribute('role')).toBe('status');
    expect(notice().textContent).toBe('');
    expect(notice().hasAttribute('data-code')).toBe(false);
    expect(notice().hasAttribute('data-until')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('RATE_LIMITED đếm ngược từng giây và tự xoá đúng lúc hết hạn; sửa chữ không xoá', () => {
    render(<ChatNoticeLine />);
    const until = performance.now() + 2_500;
    act(() => chat().setNotice({ code: 'RATE_LIMITED', until }));
    expect(notice().textContent).toBe('Bạn gửi tin quá nhanh, thử lại sau 3 giây.');
    expect(notice().getAttribute('data-code')).toBe('RATE_LIMITED');
    expect(notice().getAttribute('data-until')).toBe(String(until));
    act(() => vi.advanceTimersByTime(499));
    expect(notice().textContent).toContain('3 giây');
    act(() => vi.advanceTimersByTime(1));
    expect(notice().textContent).toContain('2 giây');
    act(() => vi.advanceTimersByTime(1_000));
    expect(notice().textContent).toContain('1 giây');
    act(() => chat().setDraft('sửa chữ không xoá đếm ngược'));
    expect(notice().textContent).toContain('1 giây');
    act(() => vi.advanceTimersByTime(999));
    expect(chat().notice).not.toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(chat().notice).toBeNull();
    expect(notice().textContent).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('thông báo mới thay thông báo cũ trước hạn: xoá theo hạn của thông báo mới', () => {
    render(<ChatNoticeLine />);
    act(() => chat().setNotice({ code: 'RATE_LIMITED', until: performance.now() + 1_000 }));
    act(() => vi.advanceTimersByTime(400));
    act(() => chat().setNotice({ code: 'RATE_LIMITED', until: performance.now() + 3_000 }));
    act(() => vi.advanceTimersByTime(1_000));
    expect(chat().notice?.code).toBe('RATE_LIMITED');
    expect(notice().textContent).toContain('2 giây');
    act(() => vi.advanceTimersByTime(2_000));
    expect(chat().notice).toBeNull();
  });

  it('hạn đã qua trước khi hiện (khung vừa mở lại) → không hiện "0 giây", xoá ngay', () => {
    act(() => chat().setNotice({ code: 'RATE_LIMITED', until: performance.now() - 1 }));
    render(<ChatNoticeLine />);
    expect(notice().textContent).toBe('');
    expect(chat().notice).toBeNull();
  });

  it('thông báo tĩnh không có hạn: giữ tới khi sửa chữ', () => {
    render(<ChatNoticeLine />);
    act(() => chat().setNotice({ code: 'SEND_FAILED', until: null }));
    act(() => vi.advanceTimersByTime(60_000));
    expect(notice().textContent).toBe('Không gửi được, thử lại.');
    expect(notice().hasAttribute('data-until')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    act(() => chat().setDraft('thử lại'));
    expect(notice().textContent).toBe('');
  });
});

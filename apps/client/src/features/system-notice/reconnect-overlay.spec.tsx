// @vitest-environment jsdom
// Lớp phủ mất kết nối (P1-49, AR-16, A-311, D-18): testid và `data-*`, chữ theo nguyên nhân, số lần thử, nút "Thử lại"
// sau 60 s gọi `onRetry`, "Đã kết nối lại" 1,5 s rồi ẩn, tầng trên màn chờ khi `aboveLoading`. Đồng hồ và bộ hẹn giờ
// giả (`performance.now` cũng giả): mỗi mốc 1 s / 60 s / 1,5 s được render lại đúng lúc, không thăm dò định kỳ.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import type { ConnectionState } from '../../net/game-socket-types';
import { hudStore } from '../../state/hud-store';
import { ReconnectOverlay } from './reconnect-overlay';

const hud = () => hudStore.getState();
const go = (state: ConnectionState, attempt: number) =>
  act(() => hud().setConnection(state, attempt, performance.now()));
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const overlay = () => screen.queryByTestId('reconnect-overlay');

beforeEach(() => {
  vi.useFakeTimers();
  hud().reset();
});

afterEach(() => {
  cleanup();
  hud().reset();
  vi.useRealTimers();
});

describe('ReconnectOverlay', () => {
  it('đang chơi bình thường: không render gì, không hẹn giờ', () => {
    const { container } = render(<ReconnectOverlay onRetry={() => undefined} aboveLoading={false} />);
    go('active', 0);
    expect(container.innerHTML).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('mất kết nối: hiện đúng lúc 1 s, testid, data-*, chữ, số lần thử; nền không bắt chuột', () => {
    const { container } = render(<ReconnectOverlay onRetry={() => undefined} aboveLoading={false} />);
    go('active', 0);
    go('reconnecting', 1);
    expect(overlay()).toBeNull();
    expect(vi.getTimerCount()).toBe(1);
    advance(999);
    expect(overlay()).toBeNull();
    advance(1);
    const panel = screen.getByTestId('reconnect-overlay');
    expect(panel.getAttribute('data-state')).toBe('reconnecting');
    expect(panel.getAttribute('data-cause')).toBe('network');
    expect(panel.getAttribute('data-attempt')).toBe('1');
    expect(panel.getAttribute('role')).toBe('status');
    expect(panel.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByTestId('reconnect-overlay-message').textContent).toBe(text.reconnect.lost);
    expect(panel.textContent).toContain('Lần thử 1');
    expect(screen.queryByTestId('reconnect-retry')).toBeNull();
    const layer = container.firstElementChild;
    expect(layer?.classList.contains('dw-reconnect')).toBe(true);
    expect(layer?.classList.contains('dw-reconnect-above-loading')).toBe(false);
    expect(vi.getTimerCount()).toBe(1); // chỉ hẹn mốc 60 s
    go('connecting', 2);
    expect(screen.getByTestId('reconnect-overlay').getAttribute('data-attempt')).toBe('2');
    expect(screen.getByTestId('reconnect-overlay').textContent).toContain('Lần thử 2');
  });

  it('sau 60 s có nút "Thử lại" gọi onRetry; không có phiên (onRetry null) thì không có nút', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<ReconnectOverlay onRetry={onRetry} aboveLoading={false} />);
    go('reconnecting', 1);
    advance(59_999);
    expect(screen.getByTestId('reconnect-overlay')).toBeTruthy();
    expect(screen.queryByTestId('reconnect-retry')).toBeNull();
    advance(1);
    const retry = screen.getByTestId('reconnect-retry');
    expect(retry.textContent).toBe(text.reconnect.retry);
    expect(fireEvent.mouseDown(retry)).toBe(false); // không lấy focus khi bấm chuột (A-274)
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    rerender(<ReconnectOverlay onRetry={null} aboveLoading={false} />);
    expect(screen.getByTestId('reconnect-overlay')).toBeTruthy();
    expect(screen.queryByTestId('reconnect-retry')).toBeNull();
  });

  it('server khởi động lại: chữ và data-cause server-restart', () => {
    render(<ReconnectOverlay onRetry={null} aboveLoading={false} />);
    act(() => hud().setLossCause('server-restart'));
    go('reconnecting', 1);
    advance(1_000);
    expect(screen.getByTestId('reconnect-overlay').getAttribute('data-cause')).toBe('server-restart');
    expect(screen.getByTestId('reconnect-overlay-message').textContent).toBe(text.reconnect.serverRestart);
  });

  it('nối lại: "Đã kết nối lại" đúng 1,5 s rồi ẩn', () => {
    render(<ReconnectOverlay onRetry={null} aboveLoading={false} />);
    go('reconnecting', 1);
    advance(3_000);
    go('connecting', 1);
    go('loading-map', 1);
    expect(screen.getByTestId('reconnect-overlay').getAttribute('data-state')).toBe('reconnecting');
    go('active', 0);
    const panel = screen.getByTestId('reconnect-overlay');
    expect(panel.getAttribute('data-state')).toBe('reconnected');
    expect(panel.hasAttribute('data-cause')).toBe(false);
    expect(screen.getByTestId('reconnect-overlay-message').textContent).toBe(text.reconnect.reconnected);
    expect(screen.queryByTestId('reconnect-retry')).toBeNull();
    advance(1_499);
    expect(overlay()).not.toBeNull();
    advance(1);
    expect(overlay()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('mất dưới 1 s: không hiện gì kể cả khi nối lại', () => {
    render(<ReconnectOverlay onRetry={null} aboveLoading={false} />);
    go('reconnecting', 1);
    advance(600);
    go('active', 0);
    advance(5_000);
    expect(overlay()).toBeNull();
  });

  it('bị kick trong lúc mất kết nối: ẩn ngay', () => {
    render(<ReconnectOverlay onRetry={null} aboveLoading={false} />);
    go('reconnecting', 1);
    advance(2_000);
    expect(overlay()).not.toBeNull();
    go('kicked', 0);
    expect(overlay()).toBeNull();
  });

  it('aboveLoading: lớp phủ ở tầng trên màn chờ game-loading', () => {
    const { container } = render(<ReconnectOverlay onRetry={null} aboveLoading />);
    go('connecting', 0);
    go('reconnecting', 1);
    advance(1_000);
    expect(container.firstElementChild?.classList.contains('dw-reconnect-above-loading')).toBe(true);
  });
});

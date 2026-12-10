// @vitest-environment jsdom
// C3.5: màn chờ `game-loading`; khung `game-error` chỉ có nút làm được thật cho từng loại lỗi (D-07), kể cả `closed`
// sau lần đăng xuất lỗi (A-310); `game-back` đóng kết nối trước khi về Chọn nhân vật; lớp phủ xoay máy chỉ ở chế độ cảm
// ứng + màn dọc, khoá điều khiển trong lúc hiện (A-228).
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../i18n/vi';
import { inputState } from '../input/input-state';
import { setActiveGameConnection } from '../net/game-connection-registry';
import { hudStore, type HudFatal } from '../state/hud-store';
import { screenStore } from '../state/screen-store';
import { GameStatusOverlay } from './game-status-overlay';
import { RotateDeviceOverlay } from './rotate-device-overlay';

beforeEach(() => {
  hudStore.getState().reset();
  screenStore.getState().showScreen('game');
});

afterEach(() => {
  cleanup();
  inputState.reset();
  setActiveGameConnection(null);
});

const ids = () => ['game-reload', 'game-retry', 'game-back'].filter((id) => screen.queryByTestId(id) !== null);

describe('GameStatusOverlay', () => {
  it('chưa hiện thế giới → game-loading; hiện rồi → không còn gì', () => {
    render(<GameStatusOverlay session={null} />);
    expect(screen.getByTestId('game-loading').textContent).toBe(text.game.loading);
    act(() => hudStore.getState().setWorldShown(true));
    expect(screen.queryByTestId('game-loading')).toBeNull();
    expect(screen.queryByTestId('game-error')).toBeNull();
  });

  it.each<[HudFatal['kind'], string, string[]]>([
    ['version', text.boot.newVersionStuck, ['game-reload']],
    ['server', text.errors.INTERNAL, ['game-retry', 'game-back']],
    ['map-load', text.game.mapLoadFailed, ['game-retry', 'game-back']],
    ['chunk', text.game.loadFailed, ['game-reload']],
    ['closed', text.game.connectionClosed, ['game-retry', 'game-back']],
  ])('lỗi %s → thông báo đúng và chỉ các nút %j', (kind, message, buttons) => {
    hudStore.getState().setFatal({ kind });
    render(<GameStatusOverlay session={{ retryNow: vi.fn() }} />);
    expect(screen.queryByTestId('game-loading')).toBeNull();
    expect(screen.getByTestId('game-error-message').textContent).toBe(message);
    expect(ids()).toEqual(buttons);
  });

  it('game-retry gọi retryNow; game-back về Chọn nhân vật; chưa có phiên thì không có game-retry', async () => {
    const user = userEvent.setup({ delay: null });
    const retryNow = vi.fn();
    hudStore.getState().setFatal({ kind: 'server' });
    const { rerender } = render(<GameStatusOverlay session={{ retryNow }} />);
    await user.click(screen.getByTestId('game-retry'));
    expect(retryNow).toHaveBeenCalledTimes(1);
    rerender(<GameStatusOverlay session={null} />);
    expect(ids()).toEqual(['game-back']);
    const close = vi.fn();
    setActiveGameConnection({ close });
    await user.click(screen.getByTestId('game-back'));
    expect(close).toHaveBeenCalledWith('leave');
    expect(screenStore.getState().screen).toBe('character-select');
  });

  it('closed: Thử lại gọi retryNow (phiên xoá khung lỗi và nối lại)', async () => {
    const user = userEvent.setup({ delay: null });
    const retryNow = vi.fn(() => hudStore.getState().setFatal(null));
    hudStore.getState().setWorldShown(true);
    hudStore.getState().setFatal({ kind: 'closed' });
    render(<GameStatusOverlay session={{ retryNow }} />);
    expect(screen.getByTestId('game-error-message').textContent).toBe(text.game.connectionClosed);
    await user.click(screen.getByTestId('game-retry'));
    expect(retryNow).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('game-error')).toBeNull();
  });
});

describe('RotateDeviceOverlay', () => {
  function stubOrientation(portrait: boolean): void {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('portrait') ? portrait : false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }

  it('cảm ứng + màn dọc → hiện, khoá điều khiển; gỡ thì mở khoá', () => {
    stubOrientation(true);
    const { unmount } = render(<RotateDeviceOverlay touchMode />);
    expect(screen.getByTestId('rotate-device-overlay').textContent).toContain(text.rotate.title);
    expect(inputState.suppressed).toBe(true);
    unmount();
    expect(inputState.suppressed).toBe(false);
  });

  it('không phải cảm ứng hoặc màn ngang → không hiện, không khoá', () => {
    stubOrientation(true);
    render(<RotateDeviceOverlay touchMode={false} />);
    expect(screen.queryByTestId('rotate-device-overlay')).toBeNull();
    cleanup();
    stubOrientation(false);
    render(<RotateDeviceOverlay touchMode />);
    expect(screen.queryByTestId('rotate-device-overlay')).toBeNull();
    expect(inputState.suppressed).toBe(false);
  });
});

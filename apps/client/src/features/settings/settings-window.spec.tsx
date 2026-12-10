// @vitest-environment jsdom
// Cửa sổ Cài đặt (P1-46, D-45, A-310, NT1-34): hai thanh trượt ghi `v / 100` ngay khi kéo, chỉ đổi đúng kênh của mình và
// lưu localStorage; nhả thanh hiệu ứng phát `ui:sfx` đúng một lần; hiện tên; chế độ điều khiển; hai lối thoát gọi đúng
// hàm của app; đăng xuất lỗi hiện `settings-error` và giữ nút để thử lại; đóng cửa sổ sau khi đã bấm Đăng xuất mà
// socket đã `closed` thì bật khung lỗi `closed` (C6.2).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../../game/bridge/game-events';
import { vi as text } from '../../i18n/vi';
import { ApiRequestError } from '../../net/http';
import { hudStore } from '../../state/hud-store';
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, settingsStore } from '../../state/settings-store';
import { SettingsWindow } from './settings-window';

const hud = () => hudStore.getState();
const settings = () => settingsStore.getState();
const value = (testId: string) => screen.getByTestId(testId).textContent;
const stored = (): unknown => JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? 'null');

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (err: unknown) => void;
}

function deferred(): Deferred {
  let resolve: () => void = () => undefined;
  let reject: (err: unknown) => void = () => undefined;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function openSettings(onLogout: () => Promise<void> = () => Promise.resolve()) {
  const onToCharacterSelect = vi.fn();
  const logout = vi.fn(onLogout);
  render(<SettingsWindow onToCharacterSelect={onToCharacterSelect} onLogout={logout} />);
  act(() => hud().openHudWindow('settings'));
  return { onToCharacterSelect, logout };
}

beforeEach(() => {
  hud().reset();
  settingsStore.setState({ ...DEFAULT_SETTINGS, musicVolume: 0.5, sfxVolume: 0.8 });
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  hud().reset();
  localStorage.clear();
});

describe('SettingsWindow: mở/đóng', () => {
  it('chỉ hiện khi openWindow là settings; Esc đóng', () => {
    render(<SettingsWindow onToCharacterSelect={vi.fn()} onLogout={vi.fn(() => Promise.resolve())} />);
    expect(screen.queryByTestId('settings-window')).toBeNull();
    act(() => hud().openHudWindow('settings'));
    const dialog = screen.getByTestId('settings-window');
    expect(within(dialog).getByRole('heading').textContent).toBe(text.settings.title);
    expect(screen.getByTestId('settings-window-close')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(hud().openWindow).toBeNull();
    expect(screen.queryByTestId('settings-window')).toBeNull();
    expect(hud().fatal).toBeNull();
  });
});

describe('SettingsWindow: âm lượng, hiện tên, chế độ điều khiển', () => {
  it('thanh trượt hiện giá trị hiện tại; kéo ghi v / 100 ngay, chỉ kênh đó, và lưu localStorage', () => {
    openSettings();
    const music = screen.getByTestId('settings-music-volume');
    const sfx = screen.getByTestId('settings-sfx-volume');
    for (const el of [music, sfx]) {
      expect(el.getAttribute('type')).toBe('range');
      expect(el.getAttribute('min')).toBe('0');
      expect(el.getAttribute('max')).toBe('100');
      expect(el.getAttribute('step')).toBe('1');
    }
    expect((music as HTMLInputElement).value).toBe('50');
    expect(value('settings-music-volume-value')).toBe('50%');
    expect(value('settings-sfx-volume-value')).toBe('80%');

    fireEvent.change(music, { target: { value: '30' } });
    expect(settings().musicVolume).toBe(0.3);
    expect(settings().sfxVolume).toBe(0.8);
    expect(value('settings-music-volume-value')).toBe('30%');
    expect(music.getAttribute('aria-valuetext')).toBe('30%');
    expect(stored()).toMatchObject({ musicVolume: 0.3, sfxVolume: 0.8 });

    fireEvent.change(sfx, { target: { value: '65' } });
    expect(settings().sfxVolume).toBe(0.65);
    expect(settings().musicVolume).toBe(0.3);
    expect(value('settings-sfx-volume-value')).toBe('65%');
    expect(stored()).toMatchObject({ musicVolume: 0.3, sfxVolume: 0.65 });

    fireEvent.change(music, { target: { value: '0' } });
    expect(settings().musicVolume).toBe(0);
    expect(value('settings-music-volume-value')).toBe('0%');
  });

  it('nhả thanh hiệu ứng sau khi đổi: phát ui:sfx đúng một lần; thanh nhạc không phát', () => {
    const played = vi.fn();
    const off = gameEvents.on('ui:sfx', played);
    try {
      openSettings();
      const sfx = screen.getByTestId('settings-sfx-volume');
      const music = screen.getByTestId('settings-music-volume');
      fireEvent.keyUp(sfx, { key: 'Tab' }); // Tab vào thanh, chưa đổi gì
      expect(played).not.toHaveBeenCalled();
      fireEvent.change(sfx, { target: { value: '40' } });
      fireEvent.change(sfx, { target: { value: '45' } });
      expect(played).not.toHaveBeenCalled(); // đang kéo
      fireEvent.pointerUp(sfx);
      expect(played).toHaveBeenCalledTimes(1);
      expect(played).toHaveBeenCalledWith({ key: 'sfx_ui_click' });
      fireEvent.pointerUp(sfx);
      fireEvent.keyUp(sfx, { key: 'ArrowRight' });
      expect(played).toHaveBeenCalledTimes(1);
      fireEvent.change(sfx, { target: { value: '46' } }); // phím mũi tên đổi 1 bước
      fireEvent.keyUp(sfx, { key: 'ArrowRight' });
      expect(played).toHaveBeenCalledTimes(2);
      fireEvent.change(music, { target: { value: '10' } });
      fireEvent.pointerUp(music);
      expect(played).toHaveBeenCalledTimes(2);
    } finally {
      off();
    }
  });

  it('ô hiện tên và nhóm chế độ điều khiển ghi settings-store', () => {
    openSettings();
    const names = screen.getByTestId('settings-show-names') as HTMLInputElement;
    expect(names.checked).toBe(true);
    expect(names.closest('label')?.textContent).toContain(text.settings.showNames);
    fireEvent.click(names);
    expect(settings().showNames).toBe(false);
    expect(names.checked).toBe(false);
    expect(stored()).toMatchObject({ showNames: false });

    const group = screen.getByTestId('settings-control-mode');
    expect(group.getAttribute('role')).toBe('radiogroup');
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((r) => r.getAttribute('data-testid'))).toEqual([
      'settings-control-mode-auto',
      'settings-control-mode-pc',
      'settings-control-mode-mobile',
    ]);
    expect(radios.map((r) => r.checked)).toEqual([true, false, false]);
    expect(radios[2]?.closest('label')?.textContent).toBe(text.settings.controlModes.mobile);
    fireEvent.click(screen.getByTestId('settings-control-mode-mobile'));
    expect(settings().controlMode).toBe('mobile');
    fireEvent.click(screen.getByTestId('settings-control-mode-pc'));
    expect(settings().controlMode).toBe('pc');
    expect(radios.map((r) => r.checked)).toEqual([false, true, false]);
    expect(stored()).toMatchObject({ controlMode: 'pc' });
  });
});

describe('SettingsWindow: lối thoát', () => {
  it('"Về chọn nhân vật" gọi onToCharacterSelect', () => {
    const { onToCharacterSelect, logout } = openSettings();
    const back = screen.getByTestId('settings-to-character-select');
    expect(back.textContent).toBe(text.settings.toCharacterSelect);
    fireEvent.click(back);
    expect(onToCharacterSelect).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
  });

  it('"Đăng xuất": đang chờ thì hiện "Đang xử lý…", khoá cả hai nút, không gửi 2 lần', async () => {
    const pendingLogout = deferred();
    const { logout } = openSettings(() => pendingLogout.promise);
    const button = screen.getByTestId('settings-logout');
    expect(button.textContent).toBe(text.settings.logout);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(logout).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe(text.common.processing);
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('settings-to-character-select') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      pendingLogout.resolve();
      await pendingLogout.promise;
    });
    expect(screen.queryByTestId('settings-error')).toBeNull();
  });

  it('đăng xuất lỗi: hiện settings-error, nút Đăng xuất còn để thử lại', async () => {
    let fail = true;
    const { logout } = openSettings(() =>
      fail ? Promise.reject(new ApiRequestError('SERVICE_UNAVAILABLE', 503)) : Promise.resolve(),
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId('settings-logout'));
      await Promise.resolve();
    });
    const error = screen.getByTestId('settings-error');
    expect(error.textContent).toBe(text.errors.SERVICE_UNAVAILABLE);
    expect(error.getAttribute('role')).toBe('alert');
    const retry = screen.getByTestId('settings-logout') as HTMLButtonElement;
    expect(retry.disabled).toBe(false);
    expect(retry.textContent).toBe(text.settings.logout);
    fail = false;
    await act(async () => {
      fireEvent.click(retry);
      await Promise.resolve();
    });
    expect(logout).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('settings-error')).toBeNull();
  });

  it('lỗi mạng không rõ mã → chữ NETWORK', async () => {
    openSettings(() => Promise.reject(new Error('boom')));
    await act(async () => {
      fireEvent.click(screen.getByTestId('settings-logout'));
      await Promise.resolve();
    });
    expect(screen.getByTestId('settings-error').textContent).toBe(text.errors.NETWORK);
  });

  it.each([
    ['Esc', () => fireEvent.keyDown(document, { key: 'Escape' }), null],
    ['nút X', () => fireEvent.click(screen.getByTestId('settings-window-close')), null],
    ['toggleWindow (gỡ khỏi cây không qua nút đóng)', () => hud().toggleWindow('settings'), null],
    ['đổi sang cửa sổ khác', () => hud().toggleWindow('world-map'), 'world-map'],
  ] as const)(
    'đóng bằng %s sau lần đăng xuất lỗi khi socket đã closed → khung lỗi closed',
    async (_how, dismiss, after) => {
      openSettings(() => {
        hud().setConnection('closed', 0, performance.now()); // logoutSession đóng socket trước REST
        return Promise.reject(new ApiRequestError('NETWORK', 0));
      });
      await act(async () => {
        fireEvent.click(screen.getByTestId('settings-logout'));
        await Promise.resolve();
      });
      expect(screen.getByTestId('settings-error')).toBeTruthy();
      expect(hud().fatal).toBeNull();
      act(() => dismiss());
      expect(hud().fatal).toEqual({ kind: 'closed' });
      expect(hud().openWindow).toBe(after);
    },
  );

  it('đóng bằng nút X khi chưa bấm Đăng xuất, hoặc khi kết nối còn sống: cửa sổ không bật khung lỗi', async () => {
    // Chỉ quy tắc của cửa sổ (A-340). Esc ở màn Game đi qua phím lệnh trước (app/key-commands.ts, pha capture): socket
    // `closed` thì phím luôn bật khung lỗi, kể cả khi chưa bấm Đăng xuất (A-348).
    openSettings(() => Promise.reject(new ApiRequestError('NETWORK', 0)));
    act(() => hud().setConnection('closed', 0, performance.now()));
    fireEvent.click(screen.getByTestId('settings-window-close'));
    expect(hud().fatal).toBeNull();
    expect(hud().openWindow).toBeNull();
    cleanup();
    hud().reset();
    openSettings(() => Promise.reject(new ApiRequestError('NETWORK', 0)));
    act(() => hud().setConnection('active', 0, performance.now()));
    await act(async () => {
      fireEvent.click(screen.getByTestId('settings-logout'));
      await Promise.resolve();
    });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(hud().fatal).toBeNull();
    expect(hud().openWindow).toBeNull();
  });
});

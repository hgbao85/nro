// @vitest-environment jsdom
// HUD (P1-44, P1-46, NT1-33, NT1-21, A-226): thanh chỉ số khớp tuyệt đối `player:stats` (BigInt dạng chuỗi), thanh EXP
// đầy ở cấp tối đa, mini-map theo `minimap:update`, tên map/khu/ping, bộ nút desktop (C/M/O, `aria-pressed`) khác chế
// độ cảm ứng (ba mục cùng id trong `touch-menu`), nút toàn màn hình chỉ khi trình duyệt hỗ trợ. Cửa sổ Thông tin nhân
// vật / Bản đồ thế giới: hud-windows.spec.tsx; cửa sổ Cài đặt: features/settings/settings-window.spec.tsx.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../../game/bridge/game-events';
import { vi as text } from '../../i18n/vi';
import { hudStore } from '../../state/hud-store';
import { Hud } from './hud';
import { enterWorld, SAMPLE_STATS as STATS } from './testing/hud-fixtures';

const hud = () => hudStore.getState();
const attr = (testId: string, name: string) => screen.getByTestId(testId).getAttribute(name);

function stubFullscreenEnabled(enabled: boolean): void {
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => enabled });
}

beforeEach(() => {
  hud().reset();
});

afterEach(() => {
  cleanup();
  hud().reset();
  Reflect.deleteProperty(document, 'fullscreenEnabled');
  Reflect.deleteProperty(document, 'fullscreenElement');
  Reflect.deleteProperty(document, 'exitFullscreen');
  Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
  Reflect.deleteProperty(window.screen, 'orientation');
});

describe('Hud: chỉ số', () => {
  it('ẩn tới khi có player:stats đầu tiên; tên, cấp, map, khu, ping', () => {
    render(<Hud touchMode={false} />);
    expect(screen.queryByTestId('hud')).toBeNull();
    enterWorld();
    expect(screen.getByTestId('hud-top-left')).toBeTruthy();
    expect(screen.getByTestId('hud-top-right')).toBeTruthy();
    expect(screen.getByTestId('hud-name').textContent).toBe('Mây_Bạc');
    expect(screen.getByTestId('hud-level').textContent).toBe('Cấp 2');
    expect(attr('hud-level', 'data-value')).toBe('2');
    expect(screen.getByTestId('hud-map-name').textContent).toBe(text.maps.dawn_village);
    expect(attr('hud-map-name', 'data-map-id')).toBe('dawn_village');
    expect(screen.getByTestId('hud-instance').textContent).toBe('Khu 1');
    expect(screen.getByTestId('hud-ping').textContent).toBe(text.hud.pingUnknown);
    expect(attr('hud-ping', 'data-value')).toBe('');
    act(() => hud().setPing(42));
    expect(screen.getByTestId('hud-ping').textContent).toBe('42 ms');
    expect(attr('hud-ping', 'data-value')).toBe('42');
    act(() => hud().setMap('windy_meadow', 'windy_meadow:3'));
    expect(screen.getByTestId('hud-map-name').textContent).toBe(text.maps.windy_meadow);
    expect(attr('hud-instance', 'data-value')).toBe('3');
  });

  it('thanh HP/KI/EXP khớp tuyệt đối payload player:stats', () => {
    render(<Hud touchMode={false} />);
    enterWorld();
    for (const [id, value, max, label] of [
      ['hud-hp-bar', 150, 200, 'HP'],
      ['hud-ki-bar', 80, 260, 'KI'],
    ] as const) {
      const bar = screen.getByTestId(id);
      expect(bar.getAttribute('role')).toBe('progressbar');
      expect(bar.getAttribute('aria-valuemin')).toBe('0');
      expect(bar.getAttribute('aria-valuenow')).toBe(String(value));
      expect(bar.getAttribute('aria-valuemax')).toBe(String(max));
      expect(bar.getAttribute('data-value')).toBe(String(value));
      expect(bar.getAttribute('data-max')).toBe(String(max));
      expect(bar.textContent).toBe(`${label} ${value}/${max}`);
    }
    const exp = screen.getByTestId('hud-exp-bar');
    expect(exp.getAttribute('data-value')).toBe('150');
    expect(exp.getAttribute('data-max')).toBe('300');
    expect(exp.getAttribute('data-level')).toBe('2');
    expect(exp.getAttribute('data-ratio')).toBe('0.250000'); // (150 − 100) / (300 − 100)
    expect(exp.textContent).toBe('EXP 25%');
    act(() => hud().setStats({ ...STATS, hp: 1, exp: '299' }));
    expect(attr('hud-hp-bar', 'data-value')).toBe('1');
    expect(attr('hud-exp-bar', 'data-ratio')).toBe('0.995000');
    expect(screen.getByTestId('hud-exp-bar').textContent).toBe('EXP 99,5%');
  });

  it('cấp tối đa: thanh EXP đầy, số EXP lớn giữ nguyên dạng chuỗi', () => {
    render(<Hud touchMode={false} />);
    enterWorld({ ...STATS, level: 100, exp: '495000', expToNext: '495000' });
    expect(attr('hud-exp-bar', 'data-ratio')).toBe('1.000000');
    expect(screen.getByTestId('hud-exp-bar').textContent).toBe('EXP 100%');
    const huge = '123456789012345678901234567890';
    act(() => hud().setStats({ ...STATS, level: 100, exp: huge, expToNext: huge }));
    expect(attr('hud-exp-bar', 'data-value')).toBe(huge);
    expect(attr('hud-exp-bar', 'data-max')).toBe(huge);
    expect(attr('hud-exp-bar', 'data-level')).toBe('100');
    expect(attr('hud-exp-bar', 'data-ratio')).toBe('1.000000');
  });

  it('mini-map: đúng 1 điểm mình, 1 điểm mỗi người khác, 1 điểm mỗi portal theo minimap:update', () => {
    render(<Hud touchMode={false} />);
    enterWorld();
    expect(screen.queryByTestId('hud-minimap')).toBeNull();
    act(() =>
      gameEvents.emit('minimap:update', {
        self: { x: 100.4, y: 479.6 },
        others: [
          { x: 400, y: 480 },
          { x: 900, y: 480 },
          { x: 1500, y: 300 },
        ],
        portals: [{ x: 3808, y: 512 }],
        mapWidth: 3840,
        mapHeight: 640,
      }),
    );
    const minimap = screen.getByTestId('hud-minimap');
    expect(minimap.getAttribute('data-map-width')).toBe('3840');
    expect(minimap.getAttribute('data-map-height')).toBe('640');
    expect(minimap.style.width).toBe('176px');
    expect(minimap.style.height).toBe('29px'); // 176 × 640 / 3840
    expect(within(minimap).getAllByTestId('hud-minimap-self')).toHaveLength(1);
    expect(within(minimap).getAllByTestId('hud-minimap-player')).toHaveLength(3);
    expect(within(minimap).getAllByTestId('hud-minimap-portal')).toHaveLength(1);
    expect(attr('hud-minimap-self', 'data-world-x')).toBe('100');
    expect(attr('hud-minimap-self', 'data-world-y')).toBe('480');
    expect(screen.getByTestId('hud-minimap-portal').style.left).toBe(`${(3808 / 3840) * 100}%`);
    act(() =>
      gameEvents.emit('minimap:update', {
        self: { x: 160, y: 480 },
        others: [],
        portals: [{ x: 3808, y: 512 }],
        mapWidth: 3840,
        mapHeight: 640,
      }),
    );
    expect(screen.queryAllByTestId('hud-minimap-player')).toHaveLength(0);
    expect(attr('hud-minimap-self', 'data-world-x')).toBe('160');
  });
});

describe('Hud: nút desktop và chế độ cảm ứng', () => {
  it('desktop: hàng nút C/M/O bật tắt cửa sổ; không có btn-menu, touch-menu, btn-fullscreen', () => {
    stubFullscreenEnabled(true);
    render(<Hud touchMode={false} />);
    enterWorld();
    const row = screen.getByTestId('hud-top-right');
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.getAttribute('data-testid')),
    ).toEqual(['hud-btn-character', 'hud-btn-world-map', 'hud-btn-settings']);
    const character = within(row).getByTestId('hud-btn-character');
    const settings = within(row).getByTestId('hud-btn-settings');
    expect(within(row).getByTestId('hud-btn-world-map').textContent).toBe(text.hud.worldMapButton);
    expect(character.textContent).toBe(text.hud.characterButton);
    expect(settings.textContent).toBe(text.hud.settingsButton);
    for (const id of ['btn-menu', 'touch-menu', 'btn-fullscreen']) expect(screen.queryByTestId(id)).toBeNull();
    fireEvent.click(character);
    expect(hud().openWindow).toBe('character-info');
    expect(character.getAttribute('aria-pressed')).toBe('true');
    expect(settings.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(character);
    expect(hud().openWindow).toBeNull();
    fireEvent.click(screen.getByTestId('hud-btn-world-map'));
    expect(hud().openWindow).toBe('world-map');
    fireEvent.click(settings);
    expect(hud().openWindow).toBe('settings');
    expect(settings.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('hud-btn-world-map').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(settings);
    expect(hud().openWindow).toBeNull();
    expect(settings.getAttribute('aria-pressed')).toBe('false');
  });

  it('cảm ứng: btn-menu mở touch-menu chứa đúng ba nút cửa sổ; chọn mục hoặc Esc thì đóng', () => {
    render(<Hud touchMode />);
    enterWorld();
    expect(screen.queryByTestId('hud-btn-character')).toBeNull();
    expect(screen.queryByTestId('touch-menu')).toBeNull();
    const menuButton = screen.getByTestId('btn-menu');
    expect(menuButton.getAttribute('aria-label')).toBe(text.hud.menu);
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(menuButton);
    const menu = screen.getByTestId('touch-menu');
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(menu)
        .getAllByRole('button')
        .map((b) => b.getAttribute('data-testid')),
    ).toEqual(['hud-btn-character', 'hud-btn-world-map', 'hud-btn-settings']);
    expect(within(menu).getByTestId('hud-btn-settings').textContent).toBe(text.hud.settingsMenuItem);
    fireEvent.click(within(menu).getByTestId('hud-btn-world-map'));
    expect(hud().openWindow).toBe('world-map');
    expect(screen.queryByTestId('touch-menu')).toBeNull();
    act(() => hud().closeWindow());
    fireEvent.click(menuButton);
    fireEvent.click(within(screen.getByTestId('touch-menu')).getByTestId('hud-btn-settings'));
    expect(hud().openWindow).toBe('settings');
    expect(hud().touchMenuOpen).toBe(false);
    expect(screen.queryByTestId('touch-menu')).toBeNull();
    act(() => hud().closeWindow());
    fireEvent.click(menuButton);
    expect(screen.getByTestId('touch-menu')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('touch-menu')).toBeNull();
    expect(hud().touchMenuOpen).toBe(false);
  });

  it('bấm chuột/chạm không đưa focus vào nút HUD (mousedown bị chặn mặc định, A-274)', () => {
    stubFullscreenEnabled(true);
    const { unmount } = render(<Hud touchMode={false} />);
    enterWorld();
    for (const id of ['hud-btn-character', 'hud-btn-world-map', 'hud-btn-settings']) {
      expect(fireEvent.mouseDown(screen.getByTestId(id)), id).toBe(false); // false = đã preventDefault
    }
    unmount();
    render(<Hud touchMode />);
    const menuButton = screen.getByTestId('btn-menu');
    expect(fireEvent.mouseDown(menuButton)).toBe(false);
    expect(fireEvent.mouseDown(screen.getByTestId('btn-fullscreen'))).toBe(false);
    fireEvent.click(menuButton);
    for (const item of within(screen.getByTestId('touch-menu')).getAllByRole('button')) {
      expect(fireEvent.mouseDown(item)).toBe(false);
    }
  });

  it('btn-fullscreen chỉ ở chế độ cảm ứng khi document.fullscreenEnabled === true', () => {
    const { unmount } = render(<Hud touchMode />);
    enterWorld();
    expect(screen.queryByTestId('btn-fullscreen')).toBeNull(); // jsdom: không có Fullscreen API
    unmount();
    stubFullscreenEnabled(false);
    render(<Hud touchMode />);
    expect(screen.queryByTestId('btn-fullscreen')).toBeNull();
    cleanup();
    stubFullscreenEnabled(true);
    render(<Hud touchMode />);
    expect(within(screen.getByTestId('hud-top-right')).getByTestId('btn-fullscreen')).toBeTruthy();
  });

  it('btn-fullscreen: vào toàn màn hình (navigationUI hide) rồi khoá ngang; đang toàn màn hình thì thoát', async () => {
    stubFullscreenEnabled(true);
    const request = vi.fn((_opts?: FullscreenOptions) => Promise.resolve());
    const lock = vi.fn((_o: string) => Promise.resolve());
    const exit = vi.fn(() => Promise.resolve());
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: request });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
    Object.defineProperty(window.screen, 'orientation', { configurable: true, value: { lock } });
    render(<Hud touchMode />);
    enterWorld();
    const button = screen.getByTestId('btn-fullscreen');
    expect(button.getAttribute('aria-label')).toBe(text.hud.fullscreen);
    fireEvent.click(button);
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    await act(async () => Promise.resolve());
    expect(lock).toHaveBeenCalledWith('landscape');
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.documentElement });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(button.getAttribute('aria-label')).toBe(text.hud.exitFullscreen);
    fireEvent.click(button);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
  });
});

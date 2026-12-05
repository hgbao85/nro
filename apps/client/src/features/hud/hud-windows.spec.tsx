// @vitest-environment jsdom
// Cửa sổ HUD M3 (P1-44, D-34, A-93, C10.4): Thông tin nhân vật chỉ đọc với `data-value` gốc (vàng "0", chỉ số gốc
// của tộc), Bản đồ thế giới có 2 map không bấm được và đánh dấu map hiện tại; Esc / nút đóng thì đóng.
import { deriveStats } from '@dw/shared';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { vi as text } from '../../i18n/vi';
import { hudStore } from '../../state/hud-store';
import { WorldMapWindow } from '../world-map/world-map-window';
import { CharacterInfoWindow } from './character-info-window';
import { bpPercent } from './hud-format';
import { enterWorld, SAMPLE_SELF } from './testing/hud-fixtures';

const hud = () => hudStore.getState();

beforeEach(() => {
  hud().reset();
});

afterEach(() => {
  cleanup();
  hud().reset();
});

describe('Cửa sổ HUD', () => {
  it('Thông tin nhân vật: chỉ đọc, data-value là giá trị gốc (vàng "0"), chỉ số gốc của tộc; Esc đóng', () => {
    render(<CharacterInfoWindow />);
    enterWorld();
    expect(screen.queryByTestId('character-info-window')).toBeNull();
    act(() => hud().toggleWindow('character-info'));
    const dialog = screen.getByTestId('character-info-window');
    const base = deriveStats('HUMAN');
    const expected: Record<string, string> = {
      name: SAMPLE_SELF.name,
      race: 'HUMAN',
      level: '2',
      hp: '150',
      ki: '80',
      exp: '150',
      power: '9007199254740993',
      potential: '12',
      gold: '0',
      atk: String(base.atk),
      def: String(base.def),
      crit: String(base.critBp),
      dodge: String(base.dodgeBp),
    };
    for (const [field, value] of Object.entries(expected)) {
      expect(within(dialog).getByTestId(`character-info-${field}`).getAttribute('data-value')).toBe(value);
    }
    expect(within(dialog).getByTestId('character-info-race').textContent).toContain(text.character.races.HUMAN.name);
    expect(within(dialog).getByTestId('character-info-power').textContent).toContain('9.007.199.254.740.993');
    expect(within(dialog).getByTestId('character-info-crit').textContent).toContain(bpPercent(base.critBp));
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((b) => b.getAttribute('data-testid')),
    ).toEqual(['character-info-window-close']);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(hud().openWindow).toBeNull();
    expect(screen.queryByTestId('character-info-window')).toBeNull();
  });

  it('Bản đồ thế giới: 2 nút map không bấm được, map hiện tại có aria-current + world-map-current', () => {
    render(<WorldMapWindow />);
    enterWorld();
    act(() => hud().toggleWindow('world-map'));
    const dialog = screen.getByTestId('world-map-window');
    const nodes = within(dialog).getAllByTestId('world-map-node');
    expect(nodes.map((n) => n.getAttribute('data-map-id'))).toEqual(['dawn_village', 'windy_meadow']);
    expect(nodes.map((n) => n.textContent)).toEqual([
      `${text.maps.dawn_village}${text.worldMap.youAreHere}`,
      text.maps.windy_meadow,
    ]);
    const current = nodes.find((n) => n.getAttribute('aria-current') === 'location');
    if (current === undefined) throw new Error('không có nút map hiện tại');
    expect(current.getAttribute('data-map-id')).toBe('dawn_village');
    expect(within(current).getByTestId('world-map-current').textContent).toBe(text.worldMap.youAreHere);
    expect(within(dialog).getAllByTestId('world-map-current')).toHaveLength(1);
    expect(dialog.querySelectorAll('line')).toHaveLength(1);
    expect(within(dialog).getAllByRole('button')).toHaveLength(1); // chỉ nút đóng, không có nút dịch chuyển (D-07)
    act(() => hud().setMap('windy_meadow', 'windy_meadow:1'));
    expect(
      within(dialog)
        .getAllByTestId('world-map-node')
        .find((n) => n.getAttribute('aria-current') === 'location')
        ?.getAttribute('data-map-id'),
    ).toBe('windy_meadow');
    fireEvent.click(screen.getByTestId('world-map-window-close'));
    expect(hud().openWindow).toBeNull();
  });
});

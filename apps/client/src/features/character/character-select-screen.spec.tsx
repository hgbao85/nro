// @vitest-environment jsdom
// P1-38: danh sách từ GET /api/characters, chưa có nhân vật → Tạo; xoá phải gõ lại đúng tên; "Vào game" ghi selectedId.
import type { Appearance, Race } from '@dw/shared';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import { authClient } from '../../net/clients';
import {
  ACCOUNT_A,
  apiErrorResponse,
  createFakeFetch,
  fakeAccessToken,
  jsonResponse,
  type FakeRoute,
} from '../../net/testing/fake-fetch';
import { characterStore } from '../../state/character-store';
import { screenStore } from '../../state/screen-store';
import { sessionStore } from '../../state/session-store';
import { CharacterSelectScreen } from './character-select-screen';

vi.mock('../../game/assets/procedural', () => ({
  drawCharacterPreview: vi.fn(),
  previewAnimInfo: () => ({ state: 'idle', frames: 4, fps: 6, loop: true }),
  characterTextureKey: (race: Race, a: Appearance) => `char_${race.toLowerCase()}_g${a.gender === 'MALE' ? 0 : 1}`,
}));

const character = (id: string, name: string, race: Race = 'HUMAN') => ({
  id,
  name,
  race,
  level: 1,
  appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
  mapId: 'dawn_village',
  createdAt: '2026-11-27T00:00:00.000Z',
});
const ALPHA = character('11111111-1111-4111-8111-111111111111', 'Alpha');
const BETA = character('22222222-2222-4222-8222-222222222222', 'Béta', 'SPIRIT');

function mountWith(route: FakeRoute) {
  const fake = createFakeFetch(route);
  vi.stubGlobal('fetch', fake.fetchFn);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query }));
  render(<CharacterSelectScreen />);
  return fake;
}

const listRoute =
  (characters: unknown[]): FakeRoute =>
  (req) => {
    if (req.path === '/api/characters' && req.method === 'GET')
      return jsonResponse(200, { characters, maxCharacters: 3 });
    if (req.method === 'DELETE') return jsonResponse(204, null);
    return apiErrorResponse(404, 'NOT_FOUND');
  };

beforeEach(() => {
  screenStore.getState().showScreen('character-select');
  characterStore.getState().reset();
  authClient.acceptAuthResponse({ accessToken: fakeAccessToken('a'), account: ACCOUNT_A });
});

afterEach(() => {
  cleanup();
  sessionStore.getState().clearSession();
});

describe('CharacterSelectScreen', () => {
  it('chưa có nhân vật → chuyển thẳng sang Tạo nhân vật', async () => {
    mountWith(listRoute([]));
    await waitFor(() => expect(screenStore.getState().screen).toBe('character-create'));
  });

  it('liệt kê nhân vật, chọn sẵn nhân vật đầu; chọn khác rồi "Vào game" → Game với selectedId', async () => {
    const user = userEvent.setup({ delay: null });
    mountWith(listRoute([ALPHA, BETA]));
    const items = await screen.findAllByTestId('char-list-item');
    expect(items.map((li) => within(li).getByTestId('char-list-name').textContent)).toEqual(['Alpha', 'Béta']);
    expect(items[0]?.dataset.selected).toBe('true');
    expect(screen.getByTestId('char-slots').textContent).toContain('2/3');

    const second = items[1];
    if (second === undefined) throw new Error('thiếu nhân vật thứ 2');
    await user.click(within(second).getByTestId('char-list-name'));
    await user.click(screen.getByTestId('char-play'));
    expect(characterStore.getState().selectedId).toBe(BETA.id);
    expect(screenStore.getState().screen).toBe('game');
  });

  it('xoá: nút xác nhận chỉ bật khi gõ đúng tên (NFC + trim), gửi confirmName rồi gỡ khỏi danh sách', async () => {
    const user = userEvent.setup({ delay: null });
    const t = mountWith(listRoute([ALPHA, BETA]));
    const items = await screen.findAllByTestId('char-list-item');
    const second = items[1];
    if (second === undefined) throw new Error('thiếu nhân vật thứ 2');
    await user.click(within(second).getByTestId('char-delete'));

    const confirm = screen.getByTestId('char-delete-confirm') as HTMLButtonElement;
    await user.type(screen.getByTestId('char-delete-input'), 'béta');
    expect(confirm.disabled).toBe(true); // phân biệt hoa thường
    await user.clear(screen.getByTestId('char-delete-input'));
    await user.type(screen.getByTestId('char-delete-input'), ' Béta '); // dạng NFD + khoảng trắng
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);

    await waitFor(() => expect(screen.queryByTestId('char-delete-dialog')).toBeNull());
    const del = t.requests.find((r) => r.method === 'DELETE');
    expect(del?.path).toBe(`/api/characters/${BETA.id}`);
    expect(del?.body).toEqual({ confirmName: ' Béta ' });
    expect(screen.getAllByTestId('char-list-item')).toHaveLength(1);
  });

  it.each([
    ['KICKED_ELSEWHERE', 'Vào lại'],
    ['GAME_SERVER_FULL', 'Thử lại'],
    ['GAME_CHARACTER_MISSING', 'Vào game'],
  ] as const)('rời màn Game với %s → char-select-notice, nút char-play "%s" (A-222)', async (notice, label) => {
    const user = userEvent.setup({ delay: null });
    screenStore.getState().showScreen('character-select', { notice });
    mountWith(listRoute([ALPHA]));
    expect(screen.getByTestId('char-select-notice').textContent).toBe(text.notice[notice]);
    const play = await screen.findByTestId('char-play');
    expect(play.textContent).toBe(label);
    await user.click(play);
    expect(screenStore.getState()).toMatchObject({ screen: 'game', notice: null });
  });

  it('không có thông báo thì không có char-select-notice', async () => {
    mountWith(listRoute([ALPHA]));
    await screen.findAllByTestId('char-list-item');
    expect(screen.queryByTestId('char-select-notice')).toBeNull();
  });

  it('lỗi tạm thời khi tải → báo lỗi + Thử lại, không đăng xuất', async () => {
    const user = userEvent.setup({ delay: null });
    let fail = true;
    mountWith((req) => (fail ? apiErrorResponse(503, 'SERVICE_UNAVAILABLE') : listRoute([ALPHA])(req)));
    expect((await screen.findByTestId('char-select-error')).textContent).toBe('Máy chủ đang bận, thử lại sau.');
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    fail = false;
    await user.click(screen.getByTestId('char-select-retry'));
    expect(await screen.findAllByTestId('char-list-item')).toHaveLength(1);
  });
});

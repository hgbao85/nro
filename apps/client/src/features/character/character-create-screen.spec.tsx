// @vitest-environment jsdom
// P1-38: tạo nhân vật 3 tộc, giới tính "Nam"/"Nữ" (D-40), preview vẽ lại ngay khi đổi lựa chọn bằng bộ sinh của
// game (contract C4), tên kiểm bằng toCharacterName trước khi gửi (NT1-13), lỗi NAME_TAKEN/CHARACTER_LIMIT.
import type { Appearance, Race } from '@dw/shared';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawCharacterPreview } from '../../game/assets/procedural';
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
import { CharacterCreateScreen } from './character-create-screen';

// Bản thay thế tối giản của bộ sinh procedural (chỉ trong test): key theo đúng mẫu ASSETS.md mục 4.5.
vi.mock('../../game/assets/procedural', () => ({
  drawCharacterPreview: vi.fn(),
  previewAnimInfo: () => ({ state: 'idle', frames: 4, fps: 6, loop: true }),
  characterTextureKey: (race: Race, a: Appearance) =>
    `char_${race.toLowerCase()}_h${a.hairStyle}_c${a.hairColor}_o${a.outfitColor}_g${a.gender === 'MALE' ? 0 : 1}`,
}));

const TOKEN = fakeAccessToken('a');

function mountWith(create: FakeRoute) {
  const fake = createFakeFetch((req) =>
    req.path === '/api/characters' && req.method === 'POST' ? create(req) : apiErrorResponse(404, 'NOT_FOUND'),
  );
  vi.stubGlobal('fetch', fake.fetchFn);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query }));
  render(<CharacterCreateScreen />);
  return { ...fake, posts: () => fake.requests.filter((r) => r.method === 'POST') };
}

const preview = () => screen.getByTestId('char-create-preview');
const pressed = (id: string) => screen.getByTestId(id).getAttribute('aria-pressed');

beforeEach(() => {
  screenStore.getState().showScreen('character-create');
  characterStore.getState().reset();
  authClient.acceptAuthResponse({ accessToken: TOKEN, account: ACCOUNT_A });
  vi.mocked(drawCharacterPreview).mockClear();
});

afterEach(() => {
  cleanup();
  sessionStore.getState().clearSession();
});

describe('CharacterCreateScreen', () => {
  it('mở ra chọn sẵn Nhân Tộc + "Nam"; nhãn giới tính lấy từ vi.ts', () => {
    mountWith(() => apiErrorResponse(500, 'INTERNAL'));
    expect(pressed('char-create-race-human')).toBe('true');
    expect(pressed('char-create-gender-male')).toBe('true');
    expect(screen.getByTestId('char-create-gender-male').textContent).toBe('Nam');
    expect(screen.getByTestId('char-create-gender-female').textContent).toBe('Nữ');
    expect(preview().dataset.textureKey).toBe('char_human_h0_c0_o0_g0');
  });

  it('đổi tộc/giới tính/tóc/màu → preview vẽ lại ngay với đúng tham số, key có hậu tố _g1', async () => {
    const user = userEvent.setup({ delay: null });
    mountWith(() => apiErrorResponse(500, 'INTERNAL'));
    for (const id of [
      'char-create-race-spirit',
      'char-create-gender-female',
      'char-create-hair-style-2',
      'char-create-hair-color-3',
      'char-create-outfit-color-1',
    ]) {
      await user.click(screen.getByTestId(id));
    }
    expect(preview().dataset.textureKey).toBe('char_spirit_h2_c3_o1_g1');
    const last = vi.mocked(drawCharacterPreview).mock.lastCall;
    expect(last?.[0]).toBe(preview());
    expect(last?.slice(1, 3)).toEqual(['SPIRIT', { gender: 'FEMALE', hairStyle: 2, hairColor: 3, outfitColor: 1 }]);
    expect(last?.[3]).toMatchObject({ anim: 'IDLE' });
    // Đổi giới tính giữ nguyên kiểu tóc và màu đã chọn (A-124)
    await user.click(screen.getByTestId('char-create-gender-male'));
    expect(preview().dataset.textureKey).toBe('char_spirit_h2_c3_o1_g0');
  });

  it.each([
    ['ab', 'NAME_INVALID'],
    ['Lá Xanh', 'NAME_INVALID'],
    ['G_M', 'NAME_RESERVED'],
    ['bot123', 'NAME_RESERVED'],
  ] as const)('tên "%s" → %s ngay ở client, không gửi request', async (name, code) => {
    const user = userEvent.setup({ delay: null });
    const t = mountWith(() => apiErrorResponse(500, 'INTERNAL'));
    await user.type(screen.getByTestId('char-create-name'), name);
    await user.click(screen.getByTestId('char-create-submit'));
    expect(screen.getByTestId('char-create-name-error').textContent).toBe(text.errors[code]);
    expect(t.posts()).toHaveLength(0);
  });

  it('hợp lệ → POST tên + tộc + ngoại hình (không chỉ số), có Bearer; xong → chọn nhân vật', async () => {
    const user = userEvent.setup({ delay: null });
    const created = {
      id: '7f1d2c3b-0000-4000-8000-000000000001',
      name: 'Lá_Xanh',
      race: 'BLOOD',
      level: 1,
      appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 0, outfitColor: 2 },
      mapId: 'dawn_village',
      createdAt: '2026-11-27T00:00:00.000Z',
    };
    const t = mountWith(() => jsonResponse(201, { character: created }));
    await user.type(screen.getByTestId('char-create-name'), ' Lá_Xanh ');
    await user.click(screen.getByTestId('char-create-race-blood'));
    await user.click(screen.getByTestId('char-create-gender-female'));
    await user.click(screen.getByTestId('char-create-hair-style-1'));
    await user.click(screen.getByTestId('char-create-outfit-color-2'));
    await user.click(screen.getByTestId('char-create-submit'));

    await waitFor(() => expect(screenStore.getState().screen).toBe('character-select'));
    expect(t.posts()[0]?.body).toEqual({
      name: 'Lá_Xanh',
      race: 'BLOOD',
      appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 0, outfitColor: 2 },
    });
    expect(t.posts()[0]?.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(characterStore.getState().selectedId).toBe(created.id);
  });

  it.each([
    ['NAME_TAKEN', 409, 'char-create-name-error'],
    ['CHARACTER_LIMIT', 409, 'char-create-error'],
    ['RATE_LIMITED', 429, 'char-create-error'],
  ] as const)('server trả %s → thông báo ở đúng chỗ', async (code, status, testId) => {
    const user = userEvent.setup({ delay: null });
    mountWith(() => apiErrorResponse(status, code));
    await user.type(screen.getByTestId('char-create-name'), 'Admin2');
    await user.click(screen.getByTestId('char-create-submit'));
    expect((await screen.findByTestId(testId)).textContent).toBe(text.errors[code]);
    expect(screenStore.getState().screen).toBe('character-create');
  });
});

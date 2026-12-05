// A-222, ARCHITECTURE.md mục 6.2/13.4: mỗi cách rời màn Game tới đúng màn (kèm thông báo) hoặc đúng khung lỗi.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authClient } from '../net/clients';
import type { GameNoticeCode } from '../net/game-socket-types';
import { ACCOUNT_A, fakeAccessToken } from '../net/testing/fake-fetch';
import { characterStore } from '../state/character-store';
import { hudStore } from '../state/hud-store';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { routeGameExit } from './game-exit';

beforeEach(() => {
  screenStore.getState().showScreen('game');
  hudStore.getState().reset();
  authClient.acceptAuthResponse({ accessToken: fakeAccessToken('a'), account: ACCOUNT_A });
  characterStore.getState().select('11111111-1111-4111-8111-111111111111');
});

afterEach(() => {
  sessionStore.getState().clearSession();
});

describe('routeGameExit', () => {
  it.each([
    ['logged-out', 'SESSION_EXPIRED'],
    ['banned', 'ACCOUNT_BANNED'],
  ] as const)('%s → xoá token và state, về Đăng nhập kèm %s', (kind, notice) => {
    const clear = vi.spyOn(authClient, 'clearAccessToken');
    hudStore.getState().setPing(30);
    routeGameExit({ kind });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(sessionStore.getState().accessToken).toBeNull();
    expect(characterStore.getState().selectedId).toBeNull();
    expect(hudStore.getState().pingMs).toBeNull();
    expect(screenStore.getState()).toMatchObject({ screen: 'login', notice });
  });

  it('maintenance → màn bảo trì, giữ phiên (D-43)', () => {
    routeGameExit({ kind: 'maintenance' });
    expect(screenStore.getState().screen).toBe('maintenance');
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
  });

  it.each<GameNoticeCode>([
    'GAME_SERVER_FULL',
    'GAME_CHARACTER_MISSING',
    'KICKED_ELSEWHERE',
    'KICKED_VIOLATION',
    'KICKED_IDLE',
    'KICKED_CHARACTER_DELETED',
  ])('character-select %s → Chọn nhân vật kèm thông báo, giữ phiên', (notice) => {
    routeGameExit({ kind: 'character-select', notice });
    expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice });
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
  });

  it.each([
    ['version-stuck', 'version'],
    ['server-error', 'server'],
    ['protocol-fault', 'map-load'],
  ] as const)('%s → ở lại màn Game, khung lỗi %s', (kind, fatal) => {
    routeGameExit({ kind });
    expect(screenStore.getState().screen).toBe('game');
    expect(hudStore.getState().fatal).toEqual({ kind: fatal });
  });
});

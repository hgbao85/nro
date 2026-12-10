// A-222, A-312, ARCHITECTURE.md mục 6.2/13.4: mỗi cách rời màn Game tới đúng màn (kèm thông báo), đúng khung lỗi, hoặc
// `kicked-dialog` trong màn Game; hai lối thoát chủ động đóng socket trước khi đổi màn; "Vào lại" dựng lại màn Game.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authClient } from '../net/clients';
import { setActiveGameConnection } from '../net/game-connection-registry';
import type { CloseReason, GameNoticeCode } from '../net/game-socket-types';
import { ACCOUNT_A, fakeAccessToken } from '../net/testing/fake-fetch';
import { characterStore } from '../state/character-store';
import { hudStore } from '../state/hud-store';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { leaveToCharacterSelect, reenterGame, routeGameExit } from './game-exit';

beforeEach(() => {
  screenStore.getState().showScreen('game');
  hudStore.getState().reset();
  authClient.acceptAuthResponse({ accessToken: fakeAccessToken('a'), account: ACCOUNT_A });
  characterStore.getState().select('11111111-1111-4111-8111-111111111111');
});

afterEach(() => {
  sessionStore.getState().clearSession();
  setActiveGameConnection(null);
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

  it.each<GameNoticeCode>(['GAME_SERVER_FULL', 'GAME_CHARACTER_MISSING', 'KICKED_CHARACTER_DELETED'])(
    'character-select %s → Chọn nhân vật kèm thông báo, giữ phiên',
    (notice) => {
      routeGameExit({ kind: 'character-select', notice });
      expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice });
      expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
      expect(hudStore.getState().kicked).toBeNull();
    },
  );

  it.each(['KICKED_ELSEWHERE', 'KICKED_VIOLATION', 'KICKED_IDLE'] as const)(
    'character-select %s → kicked-dialog trong màn Game, giữ phiên',
    (notice) => {
      routeGameExit({ kind: 'character-select', notice });
      expect(hudStore.getState().kicked).toBe(notice);
      expect(screenStore.getState()).toMatchObject({ screen: 'game', notice: null });
      expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    },
  );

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

describe('lối thoát chủ động', () => {
  it('leaveToCharacterSelect đóng kết nối đang mở (leave) TRƯỚC khi đổi màn (D-26)', () => {
    const seen: Array<[CloseReason, string]> = [];
    setActiveGameConnection({ close: (reason) => seen.push([reason, screenStore.getState().screen]) });
    leaveToCharacterSelect();
    expect(seen).toEqual([['leave', 'game']]);
    expect(screenStore.getState()).toMatchObject({ screen: 'character-select', notice: null });
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
  });

  it('leaveToCharacterSelect không có kết nối mở vẫn đổi màn', () => {
    leaveToCharacterSelect();
    expect(screenStore.getState().screen).toBe('character-select');
  });

  it('reenterGame dựng lại màn Game (nonce tăng), xoá hộp thoại và HUD cũ, giữ nhân vật đã chọn', () => {
    const before = screenStore.getState().nonce;
    hudStore.getState().setKicked('KICKED_IDLE');
    hudStore.getState().setWorldShown(true);
    reenterGame();
    expect(screenStore.getState()).toMatchObject({ screen: 'game', nonce: before + 1 });
    expect(hudStore.getState()).toMatchObject({ kicked: null, worldShown: false });
    expect(characterStore.getState().selectedId).toBe('11111111-1111-4111-8111-111111111111');
  });
});

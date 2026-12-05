// @vitest-environment jsdom
// C3.3: game-session nối socket với store HUD/toast/cài đặt và bridge; đóng ngay khi tab mất phiên (D-27); lỗi map
// chặn màn Game và đóng socket; close() gỡ mọi đăng ký.
import type { MapEnterPayload } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../game/bridge/game-events';
import { authClient } from '../net/clients';
import type { AuthProvider } from '../net/game-socket-types';
import { ACCOUNT_A, fakeAccessToken } from '../net/testing/fake-fetch';
import type { FakeGameIo } from '../net/testing/fake-game-io';
import { WELCOME } from '../net/testing/game-socket-harness';
import { hudStore } from '../state/hud-store';
import { sessionStore } from '../state/session-store';
import { settingsStore } from '../state/settings-store';
import { systemNoticeStore } from '../state/system-notice-store';
import { createGameSession, type GameSession } from './game-session';

const { created } = vi.hoisted(() => ({ created: [] as FakeGameIo[] }));
vi.mock('../net/socket-factory', async () => {
  const { FakeGameIo } = await import('../net/testing/fake-game-io');
  return {
    createGameIo: (auth: AuthProvider) => {
      const io = new FakeGameIo(auth);
      created.push(io);
      return io;
    },
  };
});

const ENTER: MapEnterPayload = {
  mapId: 'windy_meadow',
  instanceId: 'windy_meadow:2',
  mapVersion: 1,
  spawn: { x: 96, y: 640, facing: 'right' },
  reason: 'login',
};

const VIEWPORT = { cssWidth: 1280, cssHeight: 720, dpr: 1, landscape: true };

async function connected(): Promise<{ session: GameSession; io: FakeGameIo }> {
  const session = createGameSession({ characterId: WELCOME.you.characterId });
  const io = created[created.length - 1];
  if (io === undefined) throw new Error('không tạo socket');
  session.connect();
  await vi.waitFor(() => expect(io.authSent).toHaveLength(1));
  io.acceptConnect();
  io.fire('session:welcome', WELCOME);
  io.fire('map:enter', ENTER);
  return { session, io };
}

let session: GameSession | null = null;

beforeEach(() => {
  hudStore.getState().reset();
  systemNoticeStore.getState().reset();
  authClient.acceptAuthResponse({ accessToken: fakeAccessToken('a'), account: ACCOUNT_A });
});

afterEach(() => {
  session?.close('leave');
  session = null;
  sessionStore.getState().clearSession();
  gameEvents.clear();
});

describe('createGameSession', () => {
  it('welcome, map:enter, player:stats, entity:update, time:pong, system:notice → store', async () => {
    const c = await connected();
    session = c.session;
    const hud = hudStore.getState();
    expect(hud.self).toMatchObject({ eid: WELCOME.you.eid, name: WELCOME.you.name, level: 1 });
    expect(hud.map).toEqual({ mapId: 'windy_meadow', instanceId: 'windy_meadow:2', instanceNo: 2 });
    expect(hud.connection).toBe('loading-map');
    expect(hud.pingMs).toBeNull();
    const ping = c.io.emitted('time:ping')[0];
    expect(ping).toBeDefined();
    const stats = {
      hp: 1,
      hpMax: 2,
      ki: 3,
      kiMax: 4,
      exp: '5',
      expToNext: '100',
      level: 1,
      power: '0',
      potential: '0',
      gold: '0',
    };
    c.io.fire('player:stats', stats);
    c.io.fire('entity:update', { eid: 999, level: 7 });
    c.io.fire('entity:update', { eid: WELCOME.you.eid, level: 3 });
    c.io.fire('system:notice', { kind: 'warning', text: 'Cần đạt cấp 10' });
    const clientTime = (ping?.args[0] as { clientTime: number }).clientTime;
    c.io.fire('time:pong', { clientTime, serverTime: WELCOME.serverTime, tick: WELCOME.tick });
    expect(hudStore.getState().stats).toEqual(stats);
    expect(hudStore.getState().self?.level).toBe(3);
    expect(hudStore.getState().pingMs).not.toBeNull();
    expect(systemNoticeStore.getState().items.map((t) => t.text)).toEqual(['Cần đạt cấp 10']);
  });

  it('tab mất phiên (D-27) → đóng socket ngay, đồng bộ', async () => {
    const c = await connected();
    session = c.session;
    sessionStore.getState().clearSession();
    expect(c.session.socket.connection).toBe('closed');
    expect(c.io.connected).toBe(false);
  });

  it('cài đặt đổi → ui:settings; cửa sổ HUD mở/đóng → ui:keyboard-capture; transition done → worldShown', async () => {
    const c = await connected();
    session = c.session;
    const settings = vi.fn();
    const capture = vi.fn();
    gameEvents.on('ui:settings', settings);
    gameEvents.on('ui:keyboard-capture', capture);
    settingsStore.getState().setSfxVolume(0.25);
    expect(settings).toHaveBeenCalledWith(expect.objectContaining({ sfxVolume: 0.25 }));
    hudStore.getState().toggleWindow('world-map');
    hudStore.getState().toggleWindow('world-map');
    expect(capture.mock.calls).toEqual([
      [{ source: 'window', captured: true }],
      [{ source: 'window', captured: false }],
    ]);
    gameEvents.emit('scene:transition', { phase: 'done' });
    expect(hudStore.getState().worldShown).toBe(true);
  });

  it('gameDeps: nameplate qua vi, cài đặt hiện tại; map-load-failed → khung lỗi + đóng socket', async () => {
    const c = await connected();
    session = c.session;
    const deps = c.session.gameDeps(VIEWPORT);
    expect(deps.text.nameplate('An', 5)).toBe('An · Cấp 5');
    expect(deps.viewport).toEqual(VIEWPORT);
    expect(deps.settings).toEqual({
      musicVolume: settingsStore.getState().musicVolume,
      sfxVolume: settingsStore.getState().sfxVolume,
      showNames: settingsStore.getState().showNames,
    });
    deps.hooks.onFatal({ kind: 'map-load-failed', mapId: 'windy_meadow' });
    expect(hudStore.getState().fatal).toEqual({ kind: 'map-load' });
    expect(c.session.socket.connection).toBe('closed');
    c.session.retryNow();
    expect(hudStore.getState().fatal).toBeNull();
    expect(c.session.socket.connection).toBe('connecting');
  });

  it('close() gỡ mọi đăng ký: store không còn bị ghi', async () => {
    const c = await connected();
    c.session.close('leave');
    hudStore.getState().reset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // payload thiếu trường: DEV chỉ ghi log
    c.io.fire('player:stats', { hp: 1 });
    gameEvents.emit('scene:transition', { phase: 'done' });
    expect(hudStore.getState().stats).toBeNull();
    expect(hudStore.getState().worldShown).toBe(false);
  });

  it('pagehide ngắt ngay; pageshow từ bfcache nối lại', async () => {
    const c = await connected();
    session = c.session;
    const detach = c.session.attachPageLifecycle(window);
    window.dispatchEvent(new Event('pagehide'));
    expect(c.session.socket.connection).toBe('closed');
    const show = Object.assign(new Event('pageshow'), { persisted: true });
    window.dispatchEvent(show);
    expect(c.session.socket.connection).toBe('connecting');
    detach();
  });
});

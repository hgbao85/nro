// @vitest-environment jsdom
// C3.3: game-session nối socket với store HUD/toast/cài đặt/chat và bridge; đóng ngay khi tab mất phiên (D-27); lỗi map
// chặn màn Game và đóng socket; mốc mất kết nối và nguyên nhân "server khởi động lại" vào HUD (A-311); chat (P1-45);
// close() chỉ đóng socket (Thử lại vẫn chạy), dispose() gỡ mọi đăng ký.
import type { MapEnterPayload } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameEvents } from '../game/bridge/game-events';
import { authClient } from '../net/clients';
import type { AuthProvider } from '../net/game-socket-types';
import { ACCOUNT_A, fakeAccessToken } from '../net/testing/fake-fetch';
import type { FakeGameIo } from '../net/testing/fake-game-io';
import { WELCOME } from '../net/testing/game-socket-harness';
import { chatStore } from '../state/chat-store';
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
  chatStore.getState().reset();
  authClient.acceptAuthResponse({ accessToken: fakeAccessToken('a'), account: ACCOUNT_A });
});

afterEach(() => {
  session?.dispose();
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

  it('dispose() gỡ mọi đăng ký: store không còn bị ghi', async () => {
    const c = await connected();
    c.session.dispose();
    c.session.dispose();
    expect(c.session.socket.connection).toBe('closed');
    hudStore.getState().reset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // payload thiếu trường: DEV chỉ ghi log
    c.io.fire('player:stats', { hp: 1 });
    gameEvents.emit('scene:transition', { phase: 'done' });
    expect(hudStore.getState().stats).toBeNull();
    expect(hudStore.getState().worldShown).toBe(false);
    c.io.fire('chat:message', { channel: 'map', from: { eid: 3, name: 'B' }, text: 'x', ts: 1 });
    expect(chatStore.getState().lines).toEqual([]);
  });

  it('close() (đăng xuất lỗi) chỉ đóng socket: khung lỗi closed → Thử lại nối lại, HUD vẫn được ghi', async () => {
    const c = await connected();
    session = c.session;
    c.session.close('logout');
    expect(c.session.socket.connection).toBe('closed');
    expect(hudStore.getState().connection).toBe('closed');
    hudStore.getState().setFatal({ kind: 'closed' });
    c.session.retryNow();
    expect(hudStore.getState().fatal).toBeNull();
    expect(hudStore.getState().connection).toBe('connecting');
    await vi.waitFor(() => expect(c.io.authSent).toHaveLength(2));
    c.io.acceptConnect();
    c.io.fire('session:welcome', WELCOME);
    c.io.fire('map:enter', ENTER);
    expect(hudStore.getState().connection).toBe('loading-map');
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

describe('createGameSession — kết nối lại và chat (M4)', () => {
  it('mất transport → HUD có lostAt (performance.now), nguyên nhân network; welcome.limits → chat-store', async () => {
    const c = await connected();
    session = c.session;
    expect(chatStore.getState().limits).toEqual({ maxLen: 200, rateCount: 5, rateWindowMs: 10_000 });
    c.io.fire('disconnect', 'transport close');
    const hud = hudStore.getState();
    expect(hud.connection).toBe('reconnecting');
    expect(typeof hud.lostAt).toBe('number');
    expect(hud.lossCause).toBe('network');
    c.session.close('leave');
    c.session.retryNow();
    await vi.waitFor(() => expect(c.io.authSent).toHaveLength(2));
    c.io.acceptConnect();
    c.io.fire('session:welcome', {
      ...WELCOME,
      resumed: true,
      limits: { chatMaxLen: 120, chatRateCount: 3, chatRateWindowMs: 6_000, inputMaxPerSec: 25 },
    });
    expect(chatStore.getState().limits).toEqual({ maxLen: 120, rateCount: 3, rateWindowMs: 6_000 });
  });

  it('kicked SERVER_SHUTDOWN → nguyên nhân server-restart giữ qua lần reconnecting', async () => {
    const c = await connected();
    session = c.session;
    c.io.fire('kicked', { reason: 'SERVER_SHUTDOWN', message: 'x' });
    expect(hudStore.getState().lossCause).toBe('server-restart');
    c.io.fire('disconnect', 'io server disconnect');
    expect(hudStore.getState()).toMatchObject({ connection: 'reconnecting', lossCause: 'server-restart' });
    expect(hudStore.getState().lostAt).not.toBeNull();
  });

  it('chat:message → chat-store (tin của mình theo eid HUD); gõ chat → ui:keyboard-capture nguồn chat', async () => {
    const c = await connected();
    session = c.session;
    const capture = vi.fn();
    gameEvents.on('ui:keyboard-capture', capture);
    c.io.fire('chat:message', { channel: 'map', from: { eid: 3, name: 'B' }, text: 'chào', ts: 1 });
    c.io.fire('chat:message', { channel: 'map', from: { eid: WELCOME.you.eid, name: 'A' }, text: 'mình', ts: 2 });
    c.io.fire('chat:message', { channel: 'system', text: 'bảo trì', ts: 3 });
    expect(chatStore.getState().lines.map((l) => [l.channel, l.text, l.mine])).toEqual([
      ['map', 'chào', false],
      ['map', 'mình', true],
      ['system', 'bảo trì', false],
    ]);
    expect(chatStore.getState().unread).toBe(1);
    chatStore.getState().setTyping(true);
    chatStore.getState().setTyping(true);
    chatStore.getState().setTyping(false);
    expect(capture.mock.calls).toEqual([[{ source: 'chat', captured: true }], [{ source: 'chat', captured: false }]]);
  });

  it('sendChat: cổng đóng → OFFLINE; active → emit chat:send, ack ok', async () => {
    const c = await connected();
    session = c.session;
    await expect(c.session.sendChat('sớm quá')).resolves.toEqual({ ok: false, code: 'OFFLINE' });
    expect(c.io.emitted('chat:send')).toEqual([]);
    c.session.socket.sendMapReady({ mapId: ENTER.mapId, instanceId: ENTER.instanceId });
    c.io.lastAck().reply({ ok: true });
    expect(hudStore.getState().connection).toBe('active');
    const sent = c.session.sendChat('xin chào');
    expect(c.io.emitted('chat:send')[0]?.args).toEqual([{ channel: 'map', text: 'xin chào' }]);
    c.io.ackLast({ ok: true });
    await expect(sent).resolves.toEqual({ ok: true });
  });
});

// hud-store (ARCHITECTURE.md mục 6.3): chỉ dữ liệu tần suất thấp; khu tách bằng parseInstanceId dùng chung; mốc
// mất/nối lại kết nối theo bảng `setConnection` (AR-16, A-311); cửa sổ Cài đặt; lý do `kicked-dialog`; khung lỗi
// `closed` (A-310); reset.
import { describe, expect, it } from 'vitest';
import type { ConnectionState } from '../net/game-socket-types';
import { connectionTimes, createHudStore, RECONNECT_OVERLAY_DELAY_MS } from './hud-store';

const YOU = {
  eid: 17,
  characterId: '5b0c0000-0000-4000-8000-000000000001',
  name: 'Lam_Phong',
  race: 'HUMAN',
  level: 1,
  appearance: { gender: 'MALE', hairStyle: 1, hairColor: 2, outfitColor: 0 },
} as const;

const STATS = {
  hp: 120,
  hpMax: 120,
  ki: 80,
  kiMax: 80,
  exp: '0',
  expToNext: '100',
  level: 1,
  power: '0',
  potential: '0',
  gold: '0',
};

describe('hudStore', () => {
  it('trạng thái đầu: chưa có gì, pingMs null, kết nối idle', () => {
    const s = createHudStore().getState();
    expect(s).toMatchObject({
      self: null,
      stats: null,
      map: null,
      pingMs: null,
      connection: 'idle',
      reconnectAttempt: 0,
      openWindow: null,
      touchMenuOpen: false,
      worldShown: false,
      fatal: null,
      kicked: null,
      lostAt: null,
      recoveredAt: null,
      lossCause: null,
    });
  });

  it('setSelf chép riêng, setLevel chỉ đổi cấp của mình', () => {
    const store = createHudStore();
    store.getState().setSelf({ ...YOU, appearance: { ...YOU.appearance } });
    expect(store.getState().self).toEqual(YOU);
    const before = store.getState().self;
    store.getState().setLevel(1);
    expect(store.getState().self).toBe(before); // không đổi thì không tạo object mới
    store.getState().setLevel(3);
    expect(store.getState().self?.level).toBe(3);
    expect(store.getState().self?.name).toBe(YOU.name);
  });

  it('setLevel trước welcome không làm gì', () => {
    const store = createHudStore();
    store.getState().setLevel(5);
    expect(store.getState().self).toBeNull();
  });

  it('setMap tách số khu bằng parseInstanceId dùng chung; sai dạng → 0', () => {
    const store = createHudStore();
    store.getState().setMap('windy_meadow', 'windy_meadow:12');
    expect(store.getState().map).toEqual({ mapId: 'windy_meadow', instanceId: 'windy_meadow:12', instanceNo: 12 });
    store.getState().setMap('dawn_village', 'dawn_village');
    expect(store.getState().map?.instanceNo).toBe(0);
  });

  it('stats, ping, kết nối', () => {
    const store = createHudStore();
    store.getState().setStats(STATS);
    expect(store.getState().stats).toEqual(STATS);
    store.getState().setPing(42);
    expect(store.getState().pingMs).toBe(42);
    store.getState().setPing(null);
    expect(store.getState().pingMs).toBeNull();
    store.getState().setConnection('reconnecting', 3, 1_000);
    expect(store.getState()).toMatchObject({ connection: 'reconnecting', reconnectAttempt: 3 });
  });

  it('cửa sổ: toggle mở/đóng, mở cái khác thay cái đang mở, close', () => {
    const store = createHudStore();
    const s = () => store.getState();
    s().toggleWindow('character-info');
    expect(s().openWindow).toBe('character-info');
    s().toggleWindow('world-map');
    expect(s().openWindow).toBe('world-map');
    s().toggleWindow('world-map');
    expect(s().openWindow).toBeNull();
    s().openHudWindow('character-info');
    s().openHudWindow('character-info');
    expect(s().openWindow).toBe('character-info');
    s().toggleWindow('settings');
    expect(s().openWindow).toBe('settings');
    s().toggleWindow('settings');
    expect(s().openWindow).toBeNull();
    s().openHudWindow('settings');
    s().closeWindow();
    expect(s().openWindow).toBeNull();
  });

  it('kicked-dialog và khung lỗi closed', () => {
    const store = createHudStore();
    const s = () => store.getState();
    s().setKicked('KICKED_IDLE');
    expect(s().kicked).toBe('KICKED_IDLE');
    s().setKicked(null);
    expect(s().kicked).toBeNull();
    s().setFatal({ kind: 'closed' });
    expect(s().fatal).toEqual({ kind: 'closed' });
  });

  it('reset về trạng thái đầu', () => {
    const store = createHudStore();
    const s = () => store.getState();
    s().setSelf({ ...YOU, appearance: { ...YOU.appearance } });
    s().setStats(STATS);
    s().setMap('dawn_village', 'dawn_village:1');
    s().setPing(30);
    s().setConnection('active', 0, 0);
    s().toggleWindow('world-map');
    s().setTouchMenuOpen(true);
    s().setWorldShown(true);
    s().setFatal({ kind: 'server' });
    s().setKicked('KICKED_ELSEWHERE');
    s().setLossCause('server-restart');
    s().setConnection('reconnecting', 1, 500);
    s().reset();
    expect(s()).toMatchObject({
      self: null,
      stats: null,
      map: null,
      pingMs: null,
      connection: 'idle',
      openWindow: null,
      touchMenuOpen: false,
      worldShown: false,
      fatal: null,
      kicked: null,
      lostAt: null,
      recoveredAt: null,
      lossCause: null,
    });
  });
});

describe('hudStore — mốc mất/nối lại kết nối (setConnection, bảng C2.1)', () => {
  const T0 = 10_000;
  const empty = { lostAt: null, recoveredAt: null, lossCause: null };

  it('reconnecting: lostAt = lần mất đầu, recoveredAt bỏ, nguyên nhân mặc định network', () => {
    const store = createHudStore();
    const s = () => store.getState();
    s().setConnection('active', 0, 0);
    s().setConnection('reconnecting', 1, T0);
    expect(s()).toMatchObject({ connection: 'reconnecting', reconnectAttempt: 1, lostAt: T0, lossCause: 'network' });
    s().setConnection('connecting', 1, T0 + 1_000);
    s().setConnection('reconnecting', 2, T0 + 3_000);
    expect(s()).toMatchObject({ lostAt: T0, reconnectAttempt: 2, recoveredAt: null });
  });

  it.each<ConnectionState>(['connecting', 'loading-map'])('%s không đổi mốc', (state) => {
    const prev = { lostAt: T0, recoveredAt: null, lossCause: 'server-restart' as const };
    expect(connectionTimes(prev, state, T0 + 5_000)).toBe(prev);
    const recovered = { lostAt: null, recoveredAt: T0, lossCause: null };
    expect(connectionTimes(recovered, state, T0 + 5_000)).toBe(recovered);
  });

  it('active sau lần mất ≥ 1 s → recoveredAt = now; mất < 1 s → không báo; luôn xoá lostAt và nguyên nhân', () => {
    const lost = { lostAt: T0, recoveredAt: null, lossCause: 'network' as const };
    expect(connectionTimes(lost, 'active', T0 + RECONNECT_OVERLAY_DELAY_MS)).toEqual({
      lostAt: null,
      recoveredAt: T0 + RECONNECT_OVERLAY_DELAY_MS,
      lossCause: null,
    });
    expect(connectionTimes(lost, 'active', T0 + RECONNECT_OVERLAY_DELAY_MS - 1)).toEqual(empty);
    expect(connectionTimes({ lostAt: null, recoveredAt: T0, lossCause: null }, 'active', T0 + 100)).toEqual(empty);
  });

  it.each<ConnectionState>(['kicked', 'failed', 'closed', 'idle'])('%s xoá mọi mốc', (state) => {
    expect(connectionTimes({ lostAt: T0, recoveredAt: T0, lossCause: 'server-restart' }, state, T0 + 1)).toEqual(empty);
  });

  it('setLossCause(server-restart) trước reconnecting được giữ; nối lại xong thì xoá', () => {
    const store = createHudStore();
    const s = () => store.getState();
    s().setConnection('active', 0, 0);
    s().setLossCause('server-restart');
    s().setConnection('reconnecting', 1, T0);
    expect(s()).toMatchObject({ lostAt: T0, lossCause: 'server-restart' });
    s().setConnection('connecting', 1, T0 + 1_500);
    s().setConnection('loading-map', 0, T0 + 1_800);
    expect(s()).toMatchObject({ lostAt: T0, lossCause: 'server-restart' });
    s().setConnection('active', 0, T0 + 2_000);
    expect(s()).toMatchObject({ connection: 'active', lostAt: null, recoveredAt: T0 + 2_000, lossCause: null });
  });
});

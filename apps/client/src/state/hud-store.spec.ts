// hud-store (ARCHITECTURE.md mục 6.3): chỉ dữ liệu tần suất thấp; khu tách bằng parseInstanceId dùng chung; reset.
import { describe, expect, it } from 'vitest';
import { createHudStore } from './hud-store';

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
    store.getState().setConnection('reconnecting', 3);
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
    s().closeWindow();
    expect(s().openWindow).toBeNull();
  });

  it('reset về trạng thái đầu', () => {
    const store = createHudStore();
    const s = () => store.getState();
    s().setSelf({ ...YOU, appearance: { ...YOU.appearance } });
    s().setStats(STATS);
    s().setMap('dawn_village', 'dawn_village:1');
    s().setPing(30);
    s().setConnection('active', 0);
    s().toggleWindow('world-map');
    s().setTouchMenuOpen(true);
    s().setWorldShown(true);
    s().setFatal({ kind: 'server' });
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
    });
  });
});

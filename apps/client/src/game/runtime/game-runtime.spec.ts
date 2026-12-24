// GameRuntime (C5.4, C3.8): đăng ký mọi event trước khi app gọi connect(); snapshot/spawn tới trước khi dựng map được
// giữ và áp dụng ngay sau khi dựng (A-234); người chơi khác ra `frame().others` (đã nội suy, có texture), "hiện tên" áp
// cho cả mình lẫn người khác; khung debug có frame, views, session; bảng event bridge; dispose() dọn hết; đồng hồ vẽ.
import dawnVillageRaw from '@dw/shared/content/maps/dawn_village.tmj?raw';
import type { EntitySpawn, MapEnterPayload, SessionWelcomeYou } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import { InputState } from '../../input/input-state';
import { CharacterTextureCache } from '../assets/character-texture-cache';
import { MapTextureLoader } from '../assets/map-texture-loader';
import { CharacterSheetFactory, type GeneratedTexture } from '../assets/procedural';
import type { TextureSink } from '../assets/texture-sink';
import { AudioEngine } from '../audio/audio-engine';
import { TypedEventBus, type GameEventMap } from '../bridge/game-events';
import type { DwDebugSnapshot } from '../debug/debug-types';
import { GameRuntime } from './game-runtime';
import { MapDataLoader } from './map-data-loader';
import { flush } from './testing/map-transition-harness';
import { FAKE_RENDER_CLOCK_STATS, FakeGameClock } from './testing/fake-game-clock';
import { FakeGameSocket } from './testing/fake-game-socket';

const TINY: GeneratedTexture = {
  image: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
  frames: [],
  anims: [],
};
const YOU: SessionWelcomeYou = {
  eid: 7,
  characterId: '00000000-0000-4000-8000-000000000007',
  name: 'Mai',
  race: 'SPIRIT',
  level: 3,
  appearance: { gender: 'FEMALE', hairStyle: 1, hairColor: 2, outfitColor: 0 },
};
const ENTER: MapEnterPayload = {
  mapId: 'dawn_village',
  instanceId: 'dawn_village:1',
  mapVersion: 1,
  spawn: { x: 400, y: 512, facing: 'right' },
  reason: 'login',
};
const OTHER: EntitySpawn = { ...YOU, eid: 9, kind: 'player', name: 'Lan', x: 700, y: 512, anim: 0, flags: 2 };
const WELCOME = {
  protocolVersion: 1,
  serverTime: 0,
  tick: 1,
  tickRate: 20,
  snapshotEveryNTicks: 1,
  resumed: false,
  you: YOU,
};
const SCENE = {
  camera: null,
  parallax: null,
  mapW: 3840,
  mapH: 640,
  textureCount: 3,
  fps: 60,
  views: { active: 1, pooled: 31 },
};
const KEY = 'char_spirit_h1_c2_o0_g1';

class Sink implements TextureSink {
  readonly keys = new Set<string>();
  has = (k: string): boolean => this.keys.has(k);
  add = (k: string): void => void this.keys.add(k);
  remove = (k: string): void => void this.keys.delete(k);
}

function setup(opts: { debug?: boolean } = {}) {
  const socket = new FakeGameSocket();
  const clock = new FakeGameClock();
  const events = new TypedEventBus<GameEventMap>();
  const sink = new Sink();
  const characters = new CharacterTextureCache(sink, new CharacterSheetFactory(), () => () => undefined);
  const audio = new AudioEngine({
    createContext: () => null,
    volumes: { music: 0.5, sfx: 0.8 },
    gestureTarget: new EventTarget(),
  });
  const input = new InputState();
  const world = { log: [] as string[] };
  const frames: DwDebugSnapshot[] = [];
  const detach = vi.fn();
  const loader = new MapDataLoader({
    fetch: () =>
      Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(dawnVillageRaw) as unknown) }),
    sleep: () => Promise.resolve(),
  });
  const runtime = new GameRuntime({
    socket,
    clock, // tick vẽ nửa tick sau snapshot đã ghi nhận mới nhất: nội suy giữa hai mẫu cuối
    input,
    text: { nameplate: (name, level) => `${name} · ${level}` },
    hooks: { onFatal: (f) => world.log.push(`fatal:${f.kind}`) },
    viewport: { cssWidth: 1366, cssHeight: 768, dpr: 1, landscape: true },
    settings: { musicVolume: 0.5, sfxVolume: 0.8, showNames: true },
    world: {
      buildMap: (m) => world.log.push(`build:${m.mapId}`),
      keepMap: () => world.log.push('keep'),
      placeSelf: (x, y) => world.log.push(`place:${x},${y}`),
      setRenderFrozen: () => undefined,
      textureCount: () => sink.keys.size,
      resize: (vp) => world.log.push(`resize:${vp.cssWidth}x${vp.cssHeight}`),
    },
    view: {
      cover: () => undefined,
      isCovered: () => true,
      fadeOut: () => Promise.resolve(),
      fadeIn: () => Promise.resolve(),
      setProgress: () => undefined,
    },
    audio,
    textures: { maps: new MapTextureLoader(sink, () => TINY), characters },
    debug: opts.debug === false ? null : { record: (f) => frames.push(f), detach },
    tilemaps: { add: (k) => world.log.push(`tilemap+${k}`), remove: (k) => world.log.push(`tilemap-${k}`) },
    events,
    loader,
    now: () => clock.now,
  });
  return { socket, clock, events, sink, characters, audio, input, world, frames, detach, runtime };
}

describe('GameRuntime', () => {
  it('đăng ký đủ event socket ngay khi tạo (trước connect)', () => {
    const { socket } = setup();
    for (const e of [
      'session:welcome',
      'map:enter',
      'world:snapshot',
      'entity:spawn',
      'entity:despawn',
      'entity:update',
    ] as const) {
      expect(socket.handlerCount(e)).toBe(1);
    }
    expect(socket.handlerCount()).toBe(7); // + cổng gameplay
  });

  it('snapshot và spawn tới trước khi dựng map được giữ rồi áp dụng sau khi dựng, trước map:ready', async () => {
    const s = setup();
    s.socket.fire('session:welcome', WELCOME);
    s.socket.fire('map:enter', ENTER);
    s.socket.fire('entity:spawn', { tick: 5, entities: [OTHER] });
    s.socket.fire('world:snapshot', [6, 0, [400, 512, 0, 0, 2], [[9, 710, 512, 2, 2]]]);
    expect(s.runtime.frame(0).self).toBeNull();
    await flush();
    expect(s.world.log).toEqual(['tilemap+map_dawn_village', 'build:dawn_village', 'place:400,512']);
    expect(s.socket.readies).toEqual([{ mapId: 'dawn_village', instanceId: 'dawn_village:1' }]);
    expect(s.audio.music.desired).toBe('bgm_village');
    s.socket.setGate(true);
    await flush();
    const frame = s.runtime.frame(16);
    expect(frame.self).toMatchObject({ x: 400, y: 512, label: 'Mai · 3', facingLeft: false });
    expect(frame.showNames).toBe(true);
    expect(frame.self?.textureKey).toBe(KEY);
    expect(frame.others).toEqual([
      { eid: 9, textureKey: KEY, label: 'Lan · 3', x: 705, y: 512, anim: 0, facingLeft: false, alpha: 1 },
    ]);
    s.runtime.endFrame(16, SCENE);
    const dbg = s.frames.at(-1);
    expect(dbg?.map).toEqual({ mapId: 'dawn_village', instanceId: 'dawn_village:1' });
    // x/y = vị trí đã nội suy đang vẽ; serverX/Y = mẫu server mới nhất (A-315).
    expect(dbg?.entities).toEqual([
      {
        eid: 9,
        name: 'Lan',
        level: 3,
        x: 705,
        y: 512,
        serverX: 710,
        serverY: 512,
        anim: 0,
        flags: 2,
        mode: 'interp',
        textureKey: KEY,
        nameplate: 'Lan · 3',
        nameplateVisible: true,
      },
    ]);
    expect(dbg?.latestSnapshotTick).toBe(6);
    expect(dbg?.transition.phase).toBe('shown');
    expect(dbg?.self).toMatchObject({ textureKey: KEY, nameplate: 'Mai · 3', nameplateVisible: true, snaps: 0 });
    expect(dbg?.self?.render).toEqual({ x: 400, y: 512 });
    expect(dbg?.audio).toEqual({
      unlocked: false,
      music: null,
      musicVolume: 0.5,
      sfxVolume: 0.8,
      sfxPlayed: 0,
      musicGain: null,
      sfxGain: null,
    });
    expect(dbg?.views).toEqual({ active: 1, pooled: 31, pendingTextures: 0 });
    expect(dbg?.interp).toEqual({ bufferMs: (16 - 5.5) * 50, lastDelayMs: null, renderClock: FAKE_RENDER_CLOCK_STATS });
  });

  it('snapshot cũ bị bỏ; entity:update của mình đổi nameplate; map:enter mới xoá thực thể khác', async () => {
    const s = setup();
    s.socket.fire('session:welcome', WELCOME);
    s.socket.fire('map:enter', ENTER);
    await flush();
    s.socket.fire('entity:spawn', { tick: 10, entities: [OTHER] });
    s.socket.fire('world:snapshot', [12, 0, [400, 512, 0, 0, 2], [[9, 720, 512, 0, 2]]]);
    s.socket.fire('world:snapshot', [11, 0, [400, 512, 0, 0, 2], [[9, 999, 512, 0, 2]]]);
    s.socket.setGate(true);
    s.runtime.frame(0);
    s.runtime.endFrame(0, SCENE);
    expect(s.frames.at(-1)?.entities[0]).toMatchObject({ x: 715, serverX: 720, mode: 'interp' }); // 11,5 giữa 10 và 12
    s.socket.fire('entity:update', { eid: 7, level: 4 });
    expect(s.runtime.frame(16).self?.label).toBe('Mai · 4');
    s.socket.setGate(false);
    s.socket.fire('map:enter', { ...ENTER, reason: 'respawn' });
    expect(s.runtime.frame(32).others).toEqual([]);
    s.runtime.endFrame(32, SCENE);
    expect(s.frames.at(-1)?.entities).toEqual([]);
  });

  it('production (không có debug): welcome, map:enter bỏ neo; snapshot ghi nhận với `now` của runtime', async () => {
    const s = setup({ debug: false });
    s.socket.fire('session:welcome', WELCOME);
    s.socket.fire('map:enter', ENTER);
    await flush();
    s.clock.now = 40;
    s.socket.fire('world:snapshot', [7, 0, [400, 512, 0, 0, 2], []]);
    expect(s.clock.log).toEqual(['reset', 'reset', 'note:7@40']);
  });

  it('event bridge: khoá phím, âm lượng + hiện tên, viewport, tiếng bấm nút', async () => {
    const s = setup();
    const sfx = vi.spyOn(s.audio, 'playSfx');
    s.socket.fire('session:welcome', WELCOME);
    s.socket.fire('map:enter', ENTER);
    await flush();
    s.events.emit('ui:keyboard-capture', { source: 'window', captured: true });
    expect(s.input.suppressed).toBe(true);
    s.events.emit('ui:keyboard-capture', { source: 'window', captured: false });
    expect(s.input.suppressed).toBe(false);
    s.events.emit('ui:settings', { musicVolume: 0.1, sfxVolume: 0.2, showNames: false, controlMode: 'auto' });
    expect(s.audio.volumes).toEqual({ music: 0.1, sfx: 0.2 });
    s.socket.fire('entity:spawn', { tick: 2, entities: [OTHER] });
    const frame = s.runtime.frame(0);
    expect(frame.showNames).toBe(false); // áp cho mình và người khác
    expect(frame.others[0]?.label).toBe('Lan · 3');
    s.runtime.endFrame(0, SCENE);
    expect(s.frames.at(-1)?.entities[0]?.nameplateVisible).toBe(false);
    expect(s.frames.at(-1)?.self?.nameplateVisible).toBe(false);
    s.events.emit('ui:viewport', { cssWidth: 740, cssHeight: 360, landscape: true, dpr: 2 });
    expect(s.world.log.at(-1)).toBe('resize:740x360');
    s.events.emit('ui:sfx', { key: 'sfx_ui_click' });
    expect(sfx).toHaveBeenCalledWith('sfx_ui_click');
  });

  it('debug: frame tăng mỗi frame vẽ, now, session (welcome, resumed, map:enter), smoothness chưa đo', async () => {
    const s = setup();
    s.socket.fire('session:welcome', WELCOME);
    s.socket.fire('map:enter', ENTER);
    await flush();
    s.socket.setGate(true);
    for (const t of [16, 33, 50]) {
      s.runtime.frame(t);
      s.runtime.endFrame(t, SCENE);
    }
    const dbg = s.frames.at(-1);
    expect(s.frames.map((f) => f.frame)).toEqual([1, 2, 3]);
    expect(dbg?.now).toBe(50);
    expect(dbg?.session).toEqual({
      welcomes: 1,
      resumed: false,
      enter: { reason: 'login', mapId: 'dawn_village', instanceId: 'dawn_village:1', spawn: { x: 400, y: 512 } },
    });
    expect(dbg?.smoothness).toMatchObject({ measuring: false, frames: 0, violations: [] });
    expect(dbg?.smoothness.excluded).toMatchObject({ welcome: 1, mapEnter: 1 });
    s.socket.fire('session:welcome', { ...WELCOME, resumed: true });
    s.runtime.frame(66);
    s.runtime.endFrame(66, SCENE);
    expect(s.frames.at(-1)?.session).toMatchObject({ welcomes: 2, resumed: true });
  });

  it('dispose: huỷ mọi đăng ký socket và bridge, gỡ debug, đóng âm thanh, thả texture, huỷ hẹn giờ texture', async () => {
    const s = setup();
    const destroy = vi.spyOn(s.audio, 'destroy');
    const sfx = vi.spyOn(s.audio, 'playSfx');
    const disposeCache = vi.spyOn(s.characters, 'dispose');
    s.socket.fire('session:welcome', WELCOME);
    s.socket.fire('map:enter', ENTER);
    await flush();
    s.socket.fire('entity:spawn', { tick: 2, entities: [OTHER] });
    s.runtime.frame(0);
    expect(s.characters.refCount(KEY)).toBe(2); // mình + người khác cùng ngoại hình
    s.runtime.dispose();
    expect(s.characters.refCount(KEY)).toBe(0);
    s.runtime.dispose();
    expect(s.socket.handlerCount()).toBe(0);
    s.events.emit('ui:sfx', { key: 'sfx_ui_click' });
    expect(sfx).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(disposeCache).toHaveBeenCalledTimes(1);
    expect(s.detach).toHaveBeenCalledTimes(1);
  });
});

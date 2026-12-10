// Điểm vào của chunk game (AR-22; app/ nạp bằng `import('../game')`). `startGame` dựng scene, Phaser.Game và runtime;
// trả về sau khi World và Transition đã chạy (Transition phủ kín sẵn) và runtime đã đăng ký mọi event, nên app gọi
// `connect()` sau đó không lỡ gói nào. Biến debug của dev chỉ được nạp trong nhánh `import.meta.env.DEV` (NT1-40).
import Phaser from 'phaser';
import { gameTextureServices } from './assets/game-texture-services';
import { AudioEngine, createBrowserAudioContext } from './audio/audio-engine';
import type { DebugSink } from './debug/debug-types';
import type { GameDeps, GameHandle } from './game-types';
import { buildPhaserConfig } from './phaser-config';
import { GameRuntime } from './runtime/game-runtime';
import type { TilemapCache } from './runtime/ports';
import { BootScene } from './scenes/boot-scene';
import { TransitionScene } from './scenes/transition-scene';
import { WorldScene } from './scenes/world-scene';

export type { GameDeps, GameFatal, GameHandle, GameHooks, GameText, ViewportSize } from './game-types';

function phaserTilemapCache(game: Phaser.Game): TilemapCache {
  return {
    add(key, data) {
      game.cache.tilemap.add(key, { format: Phaser.Tilemaps.Formats.TILED_JSON, data });
    },
    remove(key) {
      game.cache.tilemap.remove(key);
    },
  };
}

function bootPhaser(
  host: HTMLElement,
  deps: GameDeps,
): { game: Phaser.Game; world: WorldScene; transition: TransitionScene; ready: Promise<void> } {
  let worldCreated = (): void => undefined;
  let transitionCreated = (): void => undefined;
  const ready = Promise.all([
    new Promise<void>((resolve) => (worldCreated = resolve)),
    new Promise<void>((resolve) => (transitionCreated = resolve)),
  ]).then(() => undefined);
  const world = new WorldScene({ viewport: deps.viewport, onCreate: () => worldCreated() });
  const transition = new TransitionScene({ onCreate: () => transitionCreated() });
  const game = new Phaser.Game(buildPhaserConfig(host, deps.viewport, [new BootScene(), world, transition]));
  return { game, world, transition, ready };
}

export async function startGame(host: HTMLElement, deps: GameDeps): Promise<GameHandle> {
  const debug: DebugSink | null = import.meta.env.DEV ? (await import('./debug/dw-debug')).installDwDebug() : null;
  // Cài bộ mở khoá âm thanh ngay khi màn Game hiện (cú bấm "Vào game" trước đó không tính, A-217); AudioContext được
  // tạo sẵn (tạm dừng) ở tác vụ kế tiếp, trong lúc Phaser khởi động và map còn đang tải, không trong thao tác đầu tiên.
  const audio = new AudioEngine({
    createContext: createBrowserAudioContext,
    volumes: { music: deps.settings.musicVolume, sfx: deps.settings.sfxVolume },
    gestureTarget: window,
  });
  let booted: ReturnType<typeof bootPhaser>;
  try {
    booted = bootPhaser(host, deps);
    await booted.ready;
  } catch (err) {
    audio.destroy();
    debug?.detach();
    throw err;
  }
  const { game, world, transition } = booted;
  const runtime = new GameRuntime({
    ...deps,
    world,
    view: transition,
    audio,
    textures: gameTextureServices(world),
    debug,
    tilemaps: phaserTilemapCache(game),
  });
  world.attach(runtime);
  let destroyed = false;
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      runtime.dispose();
      game.destroy(true);
    },
  };
}

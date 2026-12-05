// Bộ điều phối của game, không Phaser (C5.4): đăng ký mọi event của socket và bridge TRƯỚC khi app gọi `connect()`,
// giữ prediction, kho thực thể khác, máy chuyển map, âm thanh, mini-map, debug. WorldScene gọi `frame()` ở bước 1
// và `endFrame()` ở bước 5 của mỗi frame (ARCHITECTURE.md mục 6.4). `dispose()` huỷ mọi đăng ký.
import { deriveAnim, type AnimId, type MapEnterPayload } from '@dw/shared';
import { bgmKeyForMusic } from '../assets/procedural/audio/audio-keys';
import type { GameTextureServices } from '../assets/game-texture-services';
import type { CharacterTextureKey } from '../assets/texture-keys';
import type { AudioEngine } from '../audio/audio-engine';
import { gameEvents, type GameEventMap, type TypedEventBus, type Vec2 } from '../bridge/game-events';
import type { DebugSink } from '../debug/debug-types';
import { RemoteEntityStore } from '../entities/remote-entity-store';
import type { GameDeps } from '../game-types';
import { InputSystem } from '../systems/input-system';
import { buildMinimapUpdate, MinimapEmitter } from '../systems/minimap-system';
import { PredictionSystem } from '../systems/prediction-system';
import { buildDebugFrame, socketErrorCount, type SceneFrameInfo } from './debug-recorder';
import { MapAssets } from './map-assets';
import { MapDataLoader, type LoadedMapView } from './map-data-loader';
import { MapTransition } from './map-transition';
import type { TilemapCache, TransitionPort, WorldPort } from './ports';
import { SelfController } from './self-controller';
import { WorldFeed } from './world-feed';

export interface FrameSelf {
  readonly textureKey: CharacterTextureKey;
  readonly label: string;
  readonly showLabel: boolean;
  readonly x: number;
  readonly y: number;
  readonly anim: AnimId;
  readonly facingLeft: boolean;
}

export interface FrameResult {
  /** null khi chưa có nhân vật hoặc map đang tải (scene giữ nguyên khung cuối). */
  readonly self: FrameSelf | null;
}

/** Phần runtime mà WorldScene gọi mỗi frame. */
export interface WorldFrameSource {
  frame(nowMs: number): FrameResult;
  endFrame(nowMs: number, info: SceneFrameInfo): void;
}

export interface GameRuntimeDeps extends GameDeps {
  readonly world: WorldPort;
  readonly view: TransitionPort;
  readonly audio: AudioEngine;
  readonly textures: GameTextureServices;
  readonly debug: DebugSink | null;
  readonly tilemaps: TilemapCache;
  readonly events?: TypedEventBus<GameEventMap>;
  readonly loader?: MapDataLoader;
  readonly now?: () => number;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export class GameRuntime implements WorldFrameSource {
  private readonly unsubs: (() => void)[] = [];
  private readonly prediction: PredictionSystem;
  private readonly remote = new RemoteEntityStore();
  private readonly self: SelfController;
  private readonly feed: WorldFeed;
  private readonly transition: MapTransition;
  private readonly minimap: MinimapEmitter;
  private readonly selfOut: Mutable<FrameSelf> = {
    textureKey: 'char_human_h0_c0_o0_g0',
    label: '',
    showLabel: true,
    x: 0,
    y: 0,
    anim: 0,
    facingLeft: false,
  };
  private readonly result: Mutable<FrameResult> = { self: null };
  private builtMap: LoadedMapView | null = null;
  private builtEnter: MapEnterPayload | null = null;
  private renderPos: Readonly<Vec2> | null = null;
  private disposed = false;

  constructor(private readonly deps: GameRuntimeDeps) {
    const events = deps.events ?? gameEvents;
    const now = deps.now ?? (() => performance.now());
    const input = new InputSystem(deps.input);
    const loader = deps.loader ?? new MapDataLoader();
    this.self = new SelfController({
      textures: deps.textures.characters,
      text: deps.text,
      sfx: deps.audio,
      showNames: deps.settings.showNames,
    });
    this.prediction = new PredictionSystem(
      { sendInput: (seq, buttons) => deps.socket.sendInput(seq, buttons) },
      () => input.sample(),
      { onLocalJump: () => this.self.onLocalJump() },
    );
    this.transition = new MapTransition({
      now,
      loader,
      assets: new MapAssets(deps.textures.maps, deps.tilemaps, deps.audio.music, loader),
      view: deps.view,
      world: deps.world,
      sendMapReady: (p) => deps.socket.sendMapReady(p),
      onMapBuilt: (map, enter) => this.onMapBuilt(map, enter),
      onFatal: (f) => deps.hooks.onFatal(f),
      emit: (type, payload) => events.emit(type, payload),
    });
    this.feed = new WorldFeed({
      prediction: this.prediction,
      remote: this.remote,
      transition: this.transition,
      selfUpdate: (p) => this.self.onUpdate(p),
    });
    this.minimap = new MinimapEmitter((p) => events.emit('minimap:update', p));
    this.subscribe(events);
  }

  frame(nowMs: number): FrameResult {
    this.prediction.advance(nowMs);
    const key = this.self.textureKey;
    if (!this.feed.mapBuilt || key === null) {
      this.result.self = null;
      this.renderPos = null;
      return this.result;
    }
    const pos = this.prediction.renderPosition(nowMs);
    const predicted = this.prediction.predicted;
    const out = this.selfOut;
    out.textureKey = key;
    out.label = this.self.label;
    out.showLabel = this.self.showNames;
    out.x = pos.x;
    out.y = pos.y;
    out.anim = deriveAnim(predicted);
    out.facingLeft = predicted.facingLeft;
    this.renderPos = pos;
    this.result.self = out;
    return this.result;
  }

  endFrame(nowMs: number, info: SceneFrameInfo): void {
    const map = this.builtMap;
    const pos = this.renderPos;
    if (this.feed.mapBuilt && map !== null && pos !== null) {
      this.minimap.tick(nowMs, () => {
        const others: Vec2[] = [];
        this.remote.forEach((e) => {
          const s = e.samples[e.samples.length - 1];
          if (s !== undefined) others.push(s);
        });
        const { portals, widthPx, heightPx } = map.parsed;
        return buildMinimapUpdate({ self: pos, others, portals, mapWidth: widthPx, mapHeight: heightPx });
      });
    }
    const debug = this.deps.debug;
    if (debug === null) return;
    const { audio, socket, clock } = this.deps;
    debug.record(
      buildDebugFrame({
        now: nowMs,
        scene: info,
        enter: this.builtEnter,
        mapBuilt: this.feed.mapBuilt,
        latestSnapshotTick: this.feed.latestSnapshotTick,
        clock,
        prediction: this.prediction,
        self: { eid: this.self.eid, textureKey: this.self.textureKey },
        remote: this.remote,
        transition: this.transition,
        connection: socket.connection,
        socketErrors: socketErrorCount(socket),
        audio: {
          unlocked: audio.unlocked,
          music: audio.playingMusic,
          musicVolume: audio.volumes.music,
          sfxVolume: audio.volumes.sfx,
          sfxPlayed: audio.sfxPlayed,
        },
      }),
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.unsubs.splice(0)) off();
    this.transition.dispose();
    this.self.dispose();
    this.deps.textures.characters.dispose();
    this.deps.audio.destroy();
    this.deps.debug?.detach();
    this.remote.clear();
  }

  private onMapBuilt(map: LoadedMapView, enter: MapEnterPayload): void {
    this.prediction.enterMap(enter.spawn, map.grid);
    this.builtMap = map;
    this.builtEnter = enter;
    this.feed.onMapBuilt();
    const music = bgmKeyForMusic(map.parsed.properties.music);
    if (music !== null) this.deps.audio.playMusic(music);
  }

  private subscribe(events: TypedEventBus<GameEventMap>): void {
    const { socket, audio, input, world } = this.deps;
    this.unsubs.push(
      socket.on('session:welcome', (p) => {
        this.prediction.resetSequence();
        this.feed.onWelcome();
        this.self.onWelcome(p.you);
      }),
      socket.on('map:enter', (p) => {
        this.prediction.suspend();
        this.feed.onMapEnter();
        this.minimap.reset();
        this.transition.onMapEnter(p);
      }),
      socket.onGameplayGate((open) => {
        this.prediction.setActive(open);
        if (open) this.transition.onGameplayOpen();
      }),
      socket.on('world:snapshot', (s) => this.feed.snapshot(s)),
      socket.on('entity:spawn', (p) => this.feed.spawn(p)),
      socket.on('entity:despawn', (p) => this.feed.despawn(p)),
      socket.on('entity:update', (p) => this.feed.update(p)),
      events.on('ui:settings', (p) => {
        audio.setVolumes(p.musicVolume, p.sfxVolume);
        this.self.setShowNames(p.showNames);
      }),
      events.on('ui:keyboard-capture', (p) => input.suppress(p.source, p.captured)),
      events.on('ui:viewport', (p) => world.resize(p)),
      events.on('ui:sfx', (p) => audio.playSfx(p.key)),
    );
  }
}

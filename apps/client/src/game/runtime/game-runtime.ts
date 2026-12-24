// Bộ điều phối của game, không Phaser (C5.4, C3.8): đăng ký mọi event của socket và bridge TRƯỚC khi app gọi
// `connect()`, giữ prediction, đường ống entity khác (RemotePresenter: kho mẫu → roster + nội suy), máy chuyển map,
// âm thanh, mini-map, debug. WorldScene gọi `frame()` ở bước 1 và `endFrame()` ở bước 5 của mỗi frame
// (ARCHITECTURE.md mục 6.4). `dispose()` huỷ mọi đăng ký.
import { deriveAnim, type AnimId, type MapEnterPayload } from '@dw/shared';
import { bgmKeyForMusic } from '../assets/procedural/audio/audio-keys';
import type { GameTextureServices } from '../assets/game-texture-services';
import type { CharacterTextureKey } from '../assets/texture-keys';
import type { AudioEngine } from '../audio/audio-engine';
import { gameEvents, type GameEventMap, type TypedEventBus, type Vec2 } from '../bridge/game-events';
import type { DebugSink } from '../debug/debug-types';
import type { GameDeps } from '../game-types';
import { InputSystem } from '../systems/input-system';
import { buildMinimapUpdate, MinimapEmitter } from '../systems/minimap-system';
import { PredictionSystem } from '../systems/prediction-system';
import { DebugProbe } from './debug-probe';
import { socketErrorCount, type SceneFrameInfo } from './debug-recorder';
import { MapAssets } from './map-assets';
import { MapDataLoader, type LoadedMapView } from './map-data-loader';
import { MapTransition } from './map-transition';
import type { TilemapCache, TransitionPort, WorldPort } from './ports';
import { RemotePresenter, type OtherFrame } from './remote-presenter';
import { SelfController } from './self-controller';
import { WorldFeed } from './world-feed';

export interface FrameSelf {
  readonly textureKey: CharacterTextureKey;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly anim: AnimId;
  readonly facingLeft: boolean;
}

export interface FrameResult {
  /** null khi chưa có nhân vật hoặc map đang tải (scene giữ nguyên khung cuối). */
  readonly self: FrameSelf | null;
  /** Người chơi khác đã có texture, vị trí đã nội suy (rỗng khi map chưa dựng). */
  readonly others: readonly OtherFrame[];
  /** Tuỳ chọn "hiện tên và cấp" áp cho mình và người khác (A-306). */
  readonly showNames: boolean;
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

const NO_OTHERS: readonly OtherFrame[] = Object.freeze([]);

export class GameRuntime implements WorldFrameSource {
  private readonly unsubs: (() => void)[] = [];
  private readonly prediction: PredictionSystem;
  private readonly presenter: RemotePresenter;
  private readonly self: SelfController;
  private readonly feed: WorldFeed;
  private readonly transition: MapTransition;
  private readonly minimap: MinimapEmitter;
  private readonly probe: DebugProbe | null;
  private readonly selfOut: Mutable<FrameSelf> = {
    textureKey: 'char_human_h0_c0_o0_g0',
    label: '',
    x: 0,
    y: 0,
    anim: 0,
    facingLeft: false,
  };
  private readonly result: Mutable<FrameResult> = { self: null, others: NO_OTHERS, showNames: true };
  private readonly minimapOthers: Vec2[] = [];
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
    this.presenter = new RemotePresenter({ clock: deps.clock, textures: deps.textures.characters, text: deps.text });
    this.probe = deps.debug === null ? null : new DebugProbe(deps.debug, deps.clock);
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
    const probe = this.probe;
    // Đường áp dụng snapshot duy nhất, ở cả production lẫn dev: ghi nhận đồng hồ vẽ trước số đo, cùng `now` (D-54).
    this.feed = new WorldFeed({
      prediction: this.prediction,
      remote: this.presenter.store,
      transition: this.transition,
      clock: deps.clock,
      now,
      selfUpdate: (p) => this.self.onUpdate(p),
      onSnapshotApplied: (tick, buffered, at) => probe?.onSnapshotApplied(tick, buffered, at),
    });
    this.minimap = new MinimapEmitter((p) => events.emit('minimap:update', p));
    this.subscribe(events, now);
  }

  frame(nowMs: number): FrameResult {
    this.prediction.advance(nowMs);
    const built = this.feed.mapBuilt;
    this.result.showNames = this.self.showNames;
    this.result.others = built ? this.presenter.update(nowMs) : NO_OTHERS;
    const key = this.self.textureKey;
    if (!built || key === null) {
      this.result.self = null;
      this.renderPos = null;
      return this.result;
    }
    const pos = this.prediction.renderPosition(nowMs);
    const predicted = this.prediction.predicted;
    const out = this.selfOut;
    out.textureKey = key;
    out.label = this.self.nameplate;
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
        this.presenter.minimapPoints(this.minimapOthers); // vị trí đã nội suy, kể cả entity chờ texture (A-306)
        const { portals, widthPx, heightPx } = map.parsed;
        const others = this.minimapOthers;
        return buildMinimapUpdate({ self: pos, others, portals, mapWidth: widthPx, mapHeight: heightPx });
      });
    }
    const probe = this.probe;
    if (probe === null) return;
    const { audio, socket, clock } = this.deps;
    const gains = audio.gains;
    probe.record({
      now: nowMs,
      scene: info,
      enter: this.builtEnter,
      mapBuilt: this.feed.mapBuilt,
      latestSnapshotTick: this.feed.latestSnapshotTick,
      clock,
      prediction: this.prediction,
      self: { eid: this.self.eid, textureKey: this.self.textureKey, nameplate: this.self.nameplate, render: pos },
      showNames: this.self.showNames,
      remote: this.presenter,
      transition: this.transition,
      connection: socket.connection,
      socketErrors: socketErrorCount(socket),
      audio: {
        unlocked: audio.unlocked,
        music: audio.playingMusic,
        musicVolume: audio.volumes.music,
        sfxVolume: audio.volumes.sfx,
        sfxPlayed: audio.sfxPlayed,
        musicGain: gains.music,
        sfxGain: gains.sfx,
      },
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.unsubs.splice(0)) off();
    this.transition.dispose();
    this.presenter.dispose();
    this.self.dispose();
    this.deps.textures.characters.dispose();
    this.deps.audio.destroy();
    this.probe?.detach();
  }

  private onMapBuilt(map: LoadedMapView, enter: MapEnterPayload): void {
    this.prediction.enterMap(enter.spawn, map.grid);
    this.builtMap = map;
    this.builtEnter = enter;
    this.feed.onMapBuilt();
    const music = bgmKeyForMusic(map.parsed.properties.music);
    if (music !== null) this.deps.audio.playMusic(music);
  }

  private subscribe(events: TypedEventBus<GameEventMap>, now: () => number): void {
    const { socket, audio, input, world } = this.deps;
    this.unsubs.push(
      socket.on('session:welcome', (p) => {
        this.prediction.resetSequence();
        this.feed.onWelcome();
        this.self.onWelcome(p.you);
        this.probe?.onWelcome(p.resumed, now());
      }),
      socket.on('map:enter', (p) => {
        this.prediction.suspend();
        this.feed.onMapEnter();
        this.minimap.reset();
        this.probe?.onMapEnter(p, now());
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

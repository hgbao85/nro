// Scene thế giới (ARCHITECTURE.md mục 6.4, C5.2, C3.8): cài đặt WorldPort cho runtime; mỗi frame theo đúng thứ tự
// (1) runtime.frame → prediction + nội suy entity khác; (2) EntityRegistry đồng bộ view người chơi khác (pool);
// (3) vị trí/anim/hướng của mình (bỏ qua khi đang đóng băng); (4) camera tự tính → setZoom/setScroll → parallax;
// (5) nameplate, debug, mini-map.
import Phaser from 'phaser';
import type { CharacterTextureKey } from '../assets/texture-keys';
import { EntityRegistry } from '../entities/entity-registry';
import { PlayerView } from '../entities/player-view';
import type { ViewportSize } from '../game-types';
import type { SceneFrameInfo } from '../runtime/debug-recorder';
import type { WorldFrameSource } from '../runtime/game-runtime';
import type { LoadedMapView } from '../runtime/map-data-loader';
import type { WorldPort } from '../runtime/ports';
import { followCamera, type CameraFrame } from '../systems/camera-system';
import { parallaxLayout, type ParallaxLayout } from '../systems/parallax-system';
import { applyViewport } from '../viewport';
import { fixedOriginFor, phaserScrollFor } from './camera-adapter';
import { FpsMeter } from './fps-meter';
import { ParallaxLayers } from './parallax-layers';
import { SceneKey } from './scene-keys';
import { WorldMapView } from './world-map-view';

export interface WorldSceneDeps {
  readonly viewport: ViewportSize;
  /** Gọi khi `create()` xong (startGame chờ tín hiệu này). */
  onCreate(): void;
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export class WorldScene extends Phaser.Scene implements WorldPort {
  private source: WorldFrameSource | null = null;
  private vp: ViewportSize;
  private mapView: WorldMapView | null = null;
  private parallax: ParallaxLayers | null = null;
  private selfView: PlayerView | null = null;
  private otherViews: EntityRegistry<PlayerView> | null = null;
  private boundKey: CharacterTextureKey | null = null;
  private frozen = false;
  private cam: CameraFrame | null = null;
  private layout: ParallaxLayout | null = null;
  private mapW = 0;
  private mapH = 0;
  private hasPlaced = false;
  private placedX = 0;
  private placedY = 0;
  private readonly focus = { x: 0, y: 0 };
  private readonly fpsMeter = new FpsMeter();
  private readonly info: Mutable<SceneFrameInfo> = {
    camera: null,
    parallax: null,
    mapW: 0,
    mapH: 0,
    textureCount: 0,
    fps: 0,
    views: { active: 0, pooled: 0 },
  };

  constructor(private readonly deps: WorldSceneDeps) {
    super({ key: SceneKey.WORLD });
    this.vp = deps.viewport;
  }

  create(): void {
    this.cameras.main.setRoundPixels(false); // scroll đã làm tròn theo pixel thiết bị (camera-system)
    this.selfView = new PlayerView(this);
    this.otherViews = new EntityRegistry(() => new PlayerView(this)); // cấp sẵn 32 view (mỗi view một Text, A-306)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.deps.onCreate();
  }

  /** Gắn runtime sau khi Phaser đã khởi động (runtime cần TextureManager). */
  attach(source: WorldFrameSource): void {
    this.source = source;
  }

  override update(): void {
    const source = this.source;
    if (source === null) return;
    const now = performance.now();
    const frame = source.frame(now); // (1)
    const otherViews = this.otherViews;
    otherViews?.sync(frame.others, frame.showNames, this.cam?.zoom ?? 1); // (2)
    const self = frame.self;
    const view = this.selfView;
    if (!this.frozen && self !== null && view !== null && this.mapView !== null) {
      if (self.textureKey !== this.boundKey) {
        view.bind(self.textureKey, self.label);
        this.boundKey = self.textureKey;
      }
      view.render(self.x, self.y, self.anim, self.facingLeft, this.cam?.zoom ?? 1); // (3)
      view.setVisible(true);
      this.followCamera(self.x, self.y); // (4)
      view.setLabel(self.label); // (5) nameplate (chữ chỉ vẽ lại khi đổi)
      view.setLabelVisible(frame.showNames);
    }
    this.info.camera = this.cam;
    this.info.parallax = this.layout;
    this.info.mapW = this.mapW;
    this.info.mapH = this.mapH;
    this.info.textureCount = this.textureCount();
    this.info.fps = this.fpsMeter.frame(now); // khung thật sự vẽ (sau FramePacer, A-271)
    this.info.views.active = otherViews?.activeCount ?? 0;
    this.info.views.pooled = otherViews?.pooledCount ?? 0;
    source.endFrame(now, this.info); // (5) debug + mini-map
  }

  buildMap(map: LoadedMapView): void {
    this.mapView?.destroy();
    this.parallax?.destroy();
    this.mapView = null;
    this.parallax = null;
    const view = new WorldMapView(this, map);
    this.mapView = view;
    this.parallax = new ParallaxLayers(this, view.theme);
    this.mapW = map.parsed.widthPx;
    this.mapH = map.parsed.heightPx;
    this.cam = null;
  }

  keepMap(): void {
    // cùng map: không dựng lại gì
  }

  placeSelf(x: number, y: number, _facingLeft: boolean): void {
    this.cam = null;
    if (this.mapView !== null) this.followCamera(x, y);
    this.selfView?.setVisible(false); // hiện lại ở frame kế tiếp tại vị trí mới
  }

  setRenderFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  textureCount(): number {
    let n = 0;
    for (const key of this.textures.getTextureKeys()) if (!key.startsWith('__')) n += 1;
    return n;
  }

  resize(vp: ViewportSize): void {
    this.vp = vp;
    applyViewport(this.game, vp);
    this.cameras.main.setSize(this.scale.width, this.scale.height);
    this.cam = null;
    if (this.hasPlaced && this.mapView !== null && !this.frozen) this.followCamera(this.placedX, this.placedY);
  }

  private followCamera(x: number, y: number): void {
    if (this.mapW <= 0 || this.mapH <= 0) return;
    this.hasPlaced = true;
    this.placedX = x;
    this.placedY = y;
    this.focus.x = x;
    this.focus.y = y;
    const frame = followCamera(this.cam, this.focus, this.vp, this.mapW, this.mapH);
    this.cam = frame;
    const main = this.cameras.main;
    const { width, height } = main;
    main.setZoom(frame.zoom);
    const scroll = phaserScrollFor(frame, width, height);
    main.setScroll(scroll.x, scroll.y);
    const layout = parallaxLayout(frame, this.mapH);
    this.layout = layout;
    this.parallax?.apply(layout, fixedOriginFor(width, height, frame.zoom));
  }

  private teardown(): void {
    this.source = null;
    this.mapView?.destroy();
    this.parallax?.destroy();
    this.selfView?.destroy();
    this.otherViews?.destroy();
    this.mapView = null;
    this.parallax = null;
    this.selfView = null;
    this.otherViews = null;
  }
}

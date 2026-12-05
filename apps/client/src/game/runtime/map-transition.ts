// Máy trạng thái chuyển map (ARCHITECTURE.md mục 6.5, PROTOCOL.md mục 5.8, D-29, D-36), thuần TS:
// (1) nhận `map:enter`; (2) đóng băng hình, fade-out (nếu cần) song song với tải `.tmj`; (3) so version, giữ tài
// nguyên, dựng map (hoặc giữ map khi cùng map), đặt nhân vật, `onMapBuilt`; (4) gửi `map:ready`; (5) sau khi có CẢ
// ack `{ ok: true }` LẪN snapshot đầu (thứ tự nào cũng được): fade-in, thả tài nguyên map cũ.
// `map:enter` mới ở bất kỳ bước nào huỷ lượt cũ (AbortController); giữ/thả tài nguyên luôn cân bằng.
import { isMapId, type MapEnterPayload, type MapId, type MapReadyPayload } from '@dw/shared';
import type { GameEventMap } from '../bridge/game-events';
import type { GameFatal } from '../game-types';
import { isAbortError, type LoadedMapView } from './map-data-loader';
import type { TransitionPort, WorldPort } from './ports';

export type TransitionPhase =
  'idle' | 'covering' | 'loading' | 'awaiting-ack' | 'awaiting-snapshot' | 'revealing' | 'shown';

export interface TransitionTimings {
  mapEnterAt: number | null;
  readyAckAt: number | null;
  fadeInDoneAt: number | null;
  loadMs: number | null;
  buildMs: number | null;
}

export type GameEventEmit = <K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]) => void;

export interface MapTransitionDeps {
  now(): number;
  readonly loader: { load(mapId: MapId, signal: AbortSignal): Promise<LoadedMapView> };
  readonly assets: { acquire(map: LoadedMapView): void; scheduleRelease(mapId: MapId): void; flushReleases(): void };
  readonly view: TransitionPort;
  readonly world: Pick<WorldPort, 'buildMap' | 'keepMap' | 'placeSelf' | 'setRenderFrozen'>;
  sendMapReady(p: MapReadyPayload): void;
  onMapBuilt(map: LoadedMapView, enter: MapEnterPayload): void;
  onFatal(f: GameFatal): void;
  readonly emit: GameEventEmit;
}

interface Generation {
  readonly enter: MapEnterPayload;
  readonly abort: AbortController;
  readySent: boolean;
  acked: boolean;
  snapshotAt: number | null;
  revealing: boolean;
}

const emptyTimings = (): TransitionTimings => ({
  mapEnterAt: null,
  readyAckAt: null,
  fadeInDoneAt: null,
  loadMs: null,
  buildMs: null,
});

export class MapTransition {
  private gen: Generation | null = null;
  private current: LoadedMapView | null = null;
  private phaseValue: TransitionPhase = 'idle';
  private timingsValue: TransitionTimings = emptyTimings();
  private countValue = 0;
  /** Lớp phủ có thể đang che (một phần): bắt đầu phủ kín; hạ xuống sau một lần fade-in trọn vẹn. */
  private overlayUp = true;

  constructor(private readonly deps: MapTransitionDeps) {}

  get phase(): TransitionPhase {
    return this.phaseValue;
  }

  get timings(): Readonly<TransitionTimings> {
    return this.timingsValue;
  }

  /** Số `map:enter` đã nhận (respawn cũng tính). */
  get count(): number {
    return this.countValue;
  }

  /** Map đang được dựng trong WorldScene. */
  get currentMapId(): MapId | null {
    return this.current?.mapId ?? null;
  }

  get currentMap(): LoadedMapView | null {
    return this.current;
  }

  onMapEnter(enter: MapEnterPayload): void {
    const { deps } = this;
    this.gen?.abort.abort();
    const gen: Generation = {
      enter,
      abort: new AbortController(),
      readySent: false,
      acked: false,
      snapshotAt: null,
      revealing: false,
    };
    this.gen = gen;
    this.countValue += 1;
    this.timingsValue = { ...emptyTimings(), mapEnterAt: deps.now() };
    const mapId = enter.mapId;
    if (!isMapId(mapId)) {
      this.phaseValue = 'idle';
      deps.onFatal({ kind: 'map-load-failed', mapId });
      return;
    }
    const rebuild = this.current?.mapId !== mapId;
    const fade = !(enter.reason === 'resume' && !rebuild);
    deps.world.setRenderFrozen(true);
    this.progress(mapId, 0);
    let fadeDone: Promise<void> = Promise.resolve();
    if (fade && !deps.view.isCovered()) {
      this.phaseValue = 'covering';
      this.overlayUp = true;
      deps.emit('scene:transition', { phase: 'fade-out' });
      fadeDone = deps.view.fadeOut().then(() => {
        if (this.gen === gen && this.phaseValue === 'covering') this.enterLoadingPhase();
      });
    } else if (fade) {
      this.enterLoadingPhase();
    } else {
      this.phaseValue = 'loading';
    }
    const loadStart = deps.now();
    const current = this.current;
    const loading: Promise<LoadedMapView> =
      rebuild || current === null ? deps.loader.load(mapId, gen.abort.signal) : Promise.resolve(current);
    void this.complete(gen, rebuild, fadeDone, loading, loadStart);
  }

  /** Ack `map:ready` `{ ok: true }` của lượt hiện tại (cổng gameplay mở). */
  onGameplayOpen(): void {
    const gen = this.gen;
    if (gen === null || !gen.readySent || gen.acked) return;
    gen.acked = true;
    this.timingsValue.readyAckAt = this.deps.now();
    if (gen.snapshotAt === null) this.phaseValue = 'awaiting-snapshot';
    this.tryReveal(gen);
  }

  /** Một `world:snapshot` đã được áp dụng sau `map:enter` này. */
  onSnapshot(): void {
    const gen = this.gen;
    if (gen === null || gen.snapshotAt !== null) return;
    gen.snapshotAt = this.deps.now();
    this.tryReveal(gen);
  }

  dispose(): void {
    this.gen?.abort.abort();
    this.gen = null;
  }

  private enterLoadingPhase(): void {
    this.phaseValue = 'loading';
    this.deps.emit('scene:transition', { phase: 'loading' });
  }

  private progress(mapId: string, p: number): void {
    this.deps.view.setProgress(p);
    this.deps.emit('scene:map-loading', { mapId, progress: p });
  }

  private async complete(
    gen: Generation,
    rebuild: boolean,
    fadeDone: Promise<void>,
    loading: Promise<LoadedMapView>,
    loadStart: number,
  ): Promise<void> {
    const { deps } = this;
    const mapId = gen.enter.mapId;
    let loaded: LoadedMapView;
    try {
      const timed = loading.then((m) => {
        if (this.gen === gen) {
          this.timingsValue.loadMs = deps.now() - loadStart;
          if (rebuild) this.progress(mapId, 0.3);
        }
        return m;
      });
      [, loaded] = await Promise.all([fadeDone, timed]);
    } catch (err) {
      if (this.gen !== gen || isAbortError(err)) return;
      this.phaseValue = 'idle';
      deps.onFatal({ kind: 'map-load-failed', mapId });
      return;
    }
    if (this.gen !== gen) return;
    if (loaded.version !== gen.enter.mapVersion) {
      this.phaseValue = 'idle';
      deps.onFatal({ kind: 'map-version-mismatch', mapId });
      return;
    }
    if (!this.build(gen, loaded, rebuild)) return;
    this.phaseValue = 'awaiting-ack';
    gen.readySent = true;
    deps.sendMapReady({ mapId: gen.enter.mapId, instanceId: gen.enter.instanceId });
    this.tryReveal(gen);
  }

  /** Bước 3 (đồng bộ). Trả false nếu dựng lỗi (đã báo `onFatal`). */
  private build(gen: Generation, loaded: LoadedMapView, rebuild: boolean): boolean {
    const { deps } = this;
    const { enter } = gen;
    const buildStart = deps.now();
    if (rebuild) {
      const previous = this.current;
      deps.assets.acquire(loaded);
      if (previous !== null) deps.assets.scheduleRelease(previous.mapId);
      this.current = loaded;
      this.progress(enter.mapId, 0.7);
      try {
        deps.world.buildMap(loaded);
      } catch (err) {
        console.error('[map] build failed', err);
        this.current = null;
        deps.assets.scheduleRelease(loaded.mapId);
        this.phaseValue = 'idle';
        deps.onFatal({ kind: 'map-load-failed', mapId: enter.mapId });
        return false;
      }
    } else {
      deps.world.keepMap();
    }
    this.timingsValue.buildMs = deps.now() - buildStart;
    deps.world.placeSelf(enter.spawn.x, enter.spawn.y, enter.spawn.facing === 'left');
    deps.onMapBuilt(loaded, enter);
    this.progress(enter.mapId, 1);
    deps.emit('scene:map-ready', { mapId: enter.mapId, instanceId: enter.instanceId });
    deps.world.setRenderFrozen(false);
    return this.gen === gen;
  }

  private tryReveal(gen: Generation): void {
    if (this.gen !== gen || !gen.readySent || !gen.acked || gen.snapshotAt === null || gen.revealing) return;
    gen.revealing = true;
    void this.reveal(gen);
  }

  private async reveal(gen: Generation): Promise<void> {
    const { deps } = this;
    if (this.overlayUp || deps.view.isCovered()) {
      this.phaseValue = 'revealing';
      deps.emit('scene:transition', { phase: 'fade-in' });
      await deps.view.fadeIn();
      if (this.gen !== gen) return;
      this.overlayUp = false;
      this.timingsValue.fadeInDoneAt = deps.now();
    } else {
      this.timingsValue.fadeInDoneAt = gen.snapshotAt;
    }
    deps.emit('scene:transition', { phase: 'done' });
    deps.assets.flushReleases();
    this.phaseValue = 'shown';
  }
}

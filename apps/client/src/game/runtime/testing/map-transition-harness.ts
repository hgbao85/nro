// Bộ giả cho map-transition.spec.ts: lớp phủ, bộ tải map có thể huỷ, ghi lại mọi lời gọi tới world/assets/socket.
import type { MapEnterPayload, MapId } from '@dw/shared';
import type { GameEventMap } from '../../bridge/game-events';
import type { GameFatal } from '../../game-types';
import type { LoadedMapView } from '../map-data-loader';
import { MapTransition } from '../map-transition';
import type { TransitionPort } from '../ports';

export interface Deferred<T> {
  promise: Promise<T>;
  resolve(v: T): void;
  reject(e: unknown): void;
}
export function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
export const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

export class FakeView implements TransitionPort {
  covered = true;
  auto = true;
  readonly calls: string[] = [];
  private outs: (() => void)[] = [];
  private ins: (() => void)[] = [];
  cover(): void {
    this.covered = true;
  }
  isCovered(): boolean {
    return this.covered;
  }
  fadeOut(): Promise<void> {
    this.calls.push('fadeOut');
    return this.fade(true, this.outs);
  }
  fadeIn(): Promise<void> {
    this.calls.push('fadeIn');
    return this.fade(false, this.ins);
  }
  setProgress(p: number): void {
    this.calls.push(`progress:${p}`);
  }
  finishOut(): void {
    this.outs.splice(0).forEach((f) => f());
  }
  finishIn(): void {
    this.ins.splice(0).forEach((f) => f());
  }
  private fade(cover: boolean, queue: (() => void)[]): Promise<void> {
    if (!cover) this.covered = false;
    const done = (): void => {
      this.covered = cover;
    };
    if (this.auto) {
      done();
      return Promise.resolve();
    }
    return new Promise((res) => queue.push(() => (done(), res())));
  }
}

export const loadedMap = (mapId: MapId, version = 1): LoadedMapView =>
  ({ mapId, version, parsed: {}, tiled: {}, grid: {} }) as unknown as LoadedMapView;

export function harness() {
  let t = 0;
  const log: string[] = [];
  const events: string[] = [];
  const fatals: GameFatal[] = [];
  const sent: string[] = [];
  const loads = new Map<string, Deferred<LoadedMapView>>();
  const signals: AbortSignal[] = [];
  const view = new FakeView();
  const tr = new MapTransition({
    now: () => t,
    loader: {
      load: (mapId, signal) => {
        log.push(`load:${mapId}`);
        signals.push(signal);
        const d = deferred<LoadedMapView>();
        loads.set(mapId, d);
        signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          d.reject(err);
        });
        return d.promise;
      },
    },
    assets: {
      acquire: (m) => log.push(`acquire:${m.mapId}`),
      scheduleRelease: (id) => log.push(`scheduleRelease:${id}`),
      flushReleases: () => log.push('flush'),
    },
    view,
    world: {
      buildMap: (m) => log.push(`build:${m.mapId}`),
      keepMap: () => log.push('keep'),
      placeSelf: (x, y, left) => log.push(`place:${x},${y},${String(left)}`),
      setRenderFrozen: (f) => log.push(`frozen:${String(f)}`),
    },
    sendMapReady: (p) => {
      sent.push(`${p.mapId}|${p.instanceId}`);
      log.push('ready');
    },
    onMapBuilt: (m, e) => log.push(`built:${m.mapId}:${e.reason}`),
    onFatal: (f) => fatals.push(f),
    emit: <K extends keyof GameEventMap>(type: K, payload: GameEventMap[K]) => {
      if (type === 'scene:transition') events.push(`transition:${(payload as GameEventMap['scene:transition']).phase}`);
      if (type === 'scene:map-ready') events.push(`map-ready:${(payload as GameEventMap['scene:map-ready']).mapId}`);
    },
  });
  const tick = (ms: number): void => {
    t += ms;
  };
  return { tr, view, log, events, fatals, sent, loads, signals, tick };
}

export const enter = (
  mapId: string,
  reason: MapEnterPayload['reason'],
  instanceNo = 1,
  version = 1,
): MapEnterPayload => ({
  mapId,
  instanceId: `${mapId}:${instanceNo}`,
  mapVersion: version,
  spawn: { x: 400, y: 512, facing: 'right' },
  reason,
});

export type Harness = ReturnType<typeof harness>;

/** Đưa harness tới trạng thái đang ở `dawn_village` và đã hiện. */
export async function atDawnShown(h: Harness): Promise<void> {
  h.tr.onMapEnter(enter('dawn_village', 'login'));
  h.loads.get('dawn_village')?.resolve(loadedMap('dawn_village'));
  await flush();
  h.tr.onGameplayOpen();
  h.tr.onSnapshot();
  await flush();
  h.log.length = 0;
  h.events.length = 0;
  h.view.calls.length = 0;
}

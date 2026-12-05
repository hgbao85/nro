// Tải lười file `.tmj` của một map (NT1-20, ARCHITECTURE.md mục 6.5): chỉ gọi từ bước 2 của `map:enter` cho map đó;
// manifest chỉ giữ URL. JSON → `parseTiledMap` → `CollisionGrid`. Dữ liệu được giữ trong bộ nhớ khi còn tham chiếu
// (`retain`/`release` do MapAssets gọi), nên A → B → A trước khi kịp giải phóng không tải lại.
import { CollisionGrid, type MapId, type ParsedMap, parseTiledMap } from '@dw/shared';
import { MAP_ASSET_MANIFEST } from '../assets/map-asset-manifest';
import { TMJ_FETCH_ATTEMPTS, TMJ_FETCH_RETRY_MS } from '../game-constants';

export interface LoadedMapView {
  readonly mapId: MapId;
  readonly parsed: ParsedMap;
  /** JSON Tiled gốc (đưa vào cache tilemap của Phaser). */
  readonly tiled: unknown;
  readonly grid: CollisionGrid;
  readonly version: number;
}

export class MapLoadError extends Error {
  constructor(
    readonly mapId: string,
    message: string,
  ) {
    super(message);
    this.name = 'MapLoadError';
  }
}

export interface FetchResponseLike {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}
export type FetchLike = (url: string, init: { signal: AbortSignal }) => Promise<FetchResponseLike>;
export type AbortableSleep = (ms: number, signal: AbortSignal) => Promise<void>;

export interface MapDataLoaderDeps {
  readonly fetch?: FetchLike;
  readonly sleep?: AbortableSleep;
  readonly urlFor?: (mapId: MapId) => string;
}

function abortError(): Error {
  const err = new Error('aborted');
  err.name = 'AbortError';
  return err;
}

export function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

const defaultSleep: AbortableSleep = (ms, signal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const id = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort(): void {
      clearTimeout(id);
      reject(abortError());
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });

export class MapDataLoader {
  private readonly cache = new Map<MapId, { map: LoadedMapView; refs: number }>();
  private readonly fetchFn: FetchLike;
  private readonly sleep: AbortableSleep;
  private readonly urlFor: (mapId: MapId) => string;

  constructor(deps: MapDataLoaderDeps = {}) {
    this.fetchFn = deps.fetch ?? ((url, init) => fetch(url, init));
    this.sleep = deps.sleep ?? defaultSleep;
    this.urlFor = deps.urlFor ?? ((mapId) => MAP_ASSET_MANIFEST[mapId].tilemapUrl);
  }

  /** Map đang được giữ thì trả ngay; không thì tải (tối đa TMJ_FETCH_ATTEMPTS lần, cách nhau 1 s). */
  async load(mapId: MapId, signal: AbortSignal): Promise<LoadedMapView> {
    const cached = this.cache.get(mapId);
    if (cached !== undefined) return cached.map;
    const json = await this.fetchJson(mapId, signal);
    const result = parseTiledMap(mapId, json);
    if (!result.ok) {
      const first = result.issues[0];
      throw new MapLoadError(mapId, `parse ${mapId}: ${first === undefined ? 'lỗi' : first.message}`);
    }
    const parsed = result.map;
    const { widthTiles, heightTiles, values } = parsed.collision;
    return {
      mapId,
      parsed,
      tiled: json,
      grid: new CollisionGrid(widthTiles, heightTiles, values),
      version: parsed.properties.version,
    };
  }

  /** Giữ dữ liệu map trong bộ nhớ (MapAssets gọi khi map được dùng lần đầu). */
  retain(map: LoadedMapView): void {
    const entry = this.cache.get(map.mapId);
    if (entry === undefined) this.cache.set(map.mapId, { map, refs: 1 });
    else entry.refs += 1;
  }

  release(mapId: MapId): void {
    const entry = this.cache.get(mapId);
    if (entry === undefined) return;
    entry.refs -= 1;
    if (entry.refs <= 0) this.cache.delete(mapId);
  }

  isCached(mapId: MapId): boolean {
    return this.cache.has(mapId);
  }

  private async fetchJson(mapId: MapId, signal: AbortSignal): Promise<unknown> {
    let lastError = 'unknown';
    for (let attempt = 1; attempt <= TMJ_FETCH_ATTEMPTS; attempt++) {
      if (signal.aborted) throw abortError();
      try {
        const res = await this.fetchFn(this.urlFor(mapId), { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      } catch (err) {
        if (signal.aborted || isAbortError(err)) throw abortError();
        lastError = err instanceof Error ? err.message : String(err);
      }
      if (attempt < TMJ_FETCH_ATTEMPTS) await this.sleep(TMJ_FETCH_RETRY_MS, signal);
    }
    throw new MapLoadError(mapId, `fetch ${mapId}: ${lastError}`);
  }
}

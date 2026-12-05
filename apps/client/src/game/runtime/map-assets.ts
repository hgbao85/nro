// Tài nguyên theo map, cân bằng giữ/thả (ARCHITECTURE.md mục 6.5, NT1-20): texture qua MapTextureLoader (chỉ sinh khi
// bộ đếm của key đi từ 0 lên 1), JSON trong cache tilemap của Phaser, dữ liệu map đã parse, buffer nhạc nền.
// Thả không bao giờ làm ngay: `scheduleRelease` xếp hàng, `flushReleases` chạy sau khi map mới đã hiện (bước 5).
// A → B → A trước khi kịp hiện vẫn cân bằng: A giữ 2 → 1, B giữ 1 → 0.
import type { MapId } from '@dw/shared';
import { bgmKeyForMusic, type BgmKey } from '../assets/procedural/audio/audio-keys';
import type { LoadedMapView } from './map-data-loader';
import type { TilemapCache } from './ports';

/** Key của JSON Tiled trong `game.cache.tilemap`. */
export function tilemapCacheKey(mapId: MapId): string {
  return `map_${mapId}`;
}

export interface MapTextureRefs {
  acquire(mapId: MapId): unknown;
  release(mapId: MapId): unknown;
}

export interface MusicRelease {
  release(key: BgmKey): void;
}

export interface MapDataRefs {
  retain(map: LoadedMapView): void;
  release(mapId: MapId): void;
}

interface Held {
  count: number;
  readonly music: BgmKey | null;
}

export class MapAssets {
  private readonly held = new Map<MapId, Held>();
  private queue: MapId[] = [];

  constructor(
    private readonly textures: MapTextureRefs,
    private readonly tilemaps: TilemapCache,
    private readonly music: MusicRelease,
    private readonly data: MapDataRefs,
  ) {}

  /** Giữ mọi thứ của map (bước 3, trước khi dựng). */
  acquire(map: LoadedMapView): void {
    this.textures.acquire(map.mapId);
    const entry = this.held.get(map.mapId);
    if (entry !== undefined) {
      entry.count += 1;
      return;
    }
    this.tilemaps.add(tilemapCacheKey(map.mapId), map.tiled);
    this.data.retain(map);
    this.held.set(map.mapId, { count: 1, music: bgmKeyForMusic(map.parsed.properties.music) });
  }

  /** Xếp hàng thả một lần giữ của map (map cũ khi đổi map). */
  scheduleRelease(mapId: MapId): void {
    this.queue.push(mapId);
  }

  /** Sau khi map mới đã hiện: thả mọi lần giữ đang xếp hàng. */
  flushReleases(): void {
    const queue = this.queue;
    this.queue = [];
    for (const mapId of queue) this.releaseNow(mapId);
  }

  refCount(mapId: MapId): number {
    return this.held.get(mapId)?.count ?? 0;
  }

  get pendingReleases(): readonly MapId[] {
    return this.queue;
  }

  private releaseNow(mapId: MapId): void {
    const entry = this.held.get(mapId);
    if (entry === undefined) return;
    this.textures.release(mapId);
    entry.count -= 1;
    if (entry.count > 0) return;
    this.held.delete(mapId);
    this.tilemaps.remove(tilemapCacheKey(mapId));
    this.data.release(mapId);
    if (entry.music !== null) this.music.release(entry.music);
  }
}

// Vòng đời texture theo map (ARCHITECTURE.md mục 6.5): mỗi key có refCount; vào map chỉ sinh key còn thiếu, rời map
// giảm refCount và gỡ key về 0. Đi qua lại giữa hai map không làm số texture tăng dần (TC-P1-WLD-10).
import type { MapId } from '@dw/shared';
import { MAP_ASSET_MANIFEST } from './map-asset-manifest';
import { generateMapTexture, type GeneratedTexture } from './procedural';
import type { MapTextureKey } from './texture-keys';
import type { TextureSink } from './texture-sink';

export type MapTextureGenerator = (key: MapTextureKey) => GeneratedTexture;

export class MapTextureLoader {
  private readonly refs = new Map<MapTextureKey, number>();

  constructor(
    private readonly sink: TextureSink,
    private readonly generate: MapTextureGenerator = generateMapTexture,
  ) {}

  /** Giữ texture của map (gọi khi nhận `map:enter`); trả các key vừa sinh mới. */
  acquire(mapId: MapId): MapTextureKey[] {
    const created: MapTextureKey[] = [];
    for (const key of MAP_ASSET_MANIFEST[mapId].textures) {
      const n = this.refs.get(key) ?? 0;
      if (n === 0 && !this.sink.has(key)) {
        this.sink.add(key, this.generate(key));
        created.push(key);
      }
      this.refs.set(key, n + 1);
    }
    return created;
  }

  /** Thả texture của map cũ (gọi sau fade-in ở map mới); trả các key đã gỡ. */
  release(mapId: MapId): MapTextureKey[] {
    const removed: MapTextureKey[] = [];
    for (const key of MAP_ASSET_MANIFEST[mapId].textures) {
      const n = this.refs.get(key) ?? 0;
      if (n <= 0) continue;
      if (n === 1) {
        this.refs.delete(key);
        this.sink.remove(key);
        removed.push(key);
      } else {
        this.refs.set(key, n - 1);
      }
    }
    return removed;
  }

  refCount(key: MapTextureKey): number {
    return this.refs.get(key) ?? 0;
  }
}

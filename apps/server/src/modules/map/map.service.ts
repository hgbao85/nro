// MapService (P1-27): parse + validate đủ bộ MAP_IDS từ MAP_SOURCES lúc khởi động (MapValidationError → server không
// lên), dựng `LoadedMap` (CollisionGrid, AABB portal) một lần; world/movement/session tra map qua đây.
import { createMapRegistry, isMapId, type MapId, type MapSource } from '@dw/shared';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { buildLoadedMap, type LoadedMap } from './loaded-map';
import { MAP_SOURCES } from './map-sources';
import { type ResolvedPosition, resolveLoadPosition, type StoredPosition } from './position-resolver';

export interface MapLookup {
  find(mapId: string): LoadedMap | undefined;
  get(mapId: MapId): LoadedMap;
}

@Injectable()
export class MapService implements OnModuleInit, MapLookup {
  private loaded: ReadonlyMap<MapId, LoadedMap> | null = null;
  private order: readonly MapId[] = [];

  constructor(@Inject(MAP_SOURCES) private readonly sources: readonly MapSource[]) {}

  onModuleInit(): void {
    this.ensureLoaded();
  }

  /** MAP_IDS theo thứ tự = thứ tự duyệt khu trong tick (A-211). */
  get ids(): readonly MapId[] {
    this.ensureLoaded();
    return this.order;
  }

  /** Map phải có (lỗi lập trình nếu thiếu). */
  get(mapId: MapId): LoadedMap {
    const map = this.ensureLoaded().get(mapId);
    if (map === undefined) throw new Error(`Map "${mapId}" chưa được nạp`);
    return map;
  }

  /** Tra theo chuỗi chưa kiểm (ví dụ `mapId` đọc từ DB); không có thì `undefined`. */
  find(mapId: string): LoadedMap | undefined {
    return isMapId(mapId) ? this.ensureLoaded().get(mapId) : undefined;
  }

  resolveLoadPosition(stored: StoredPosition): ResolvedPosition {
    return resolveLoadPosition(this, stored);
  }

  /** Nạp lười để thứ tự hook `onModuleInit` giữa các module không quan trọng; chỉ nạp một lần. */
  private ensureLoaded(): ReadonlyMap<MapId, LoadedMap> {
    if (this.loaded !== null) return this.loaded;
    const registry = createMapRegistry(this.sources);
    const byId = new Map<MapId, LoadedMap>();
    for (const id of registry.ids) byId.set(id, buildLoadedMap(registry.get(id)));
    this.order = registry.ids;
    this.loaded = byId;
    return byId;
  }
}

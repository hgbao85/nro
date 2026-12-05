// Map đã nạp cho server (ARCHITECTURE.md mục 10.1): dữ liệu đã parse + validate của `@dw/shared`, cộng lưới va chạm
// `CollisionGrid` của physics và hộp AABB của từng portal (dựng một lần lúc khởi động, dùng mỗi tick).
import {
  type Aabb,
  aabbFromRect,
  CollisionGrid,
  DEFAULT_SPAWN_NAME,
  findSpawn,
  isMapId,
  type MapId,
  type MapPortal,
  type MapSpawn,
  type ParsedMap,
} from '@dw/shared';

export interface LoadedPortal extends MapPortal {
  /** Hình chữ nhật của portal dưới dạng AABB nửa mở (so với `playerAabb`). */
  readonly box: Aabb;
}

export interface LoadedMap {
  readonly mapId: MapId;
  readonly displayName: string;
  /** Thuộc tính map `version` trong Tiled, gửi trong `map:enter.mapVersion`. */
  readonly version: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly grid: CollisionGrid;
  /** Spawn `default` (A-81): vào map lần đầu, rơi khỏi đáy, đặt lại vị trí hỏng. */
  readonly defaultSpawn: MapSpawn;
  spawn(spawnName: string): MapSpawn | undefined;
  /** Theo thứ tự trong file Tiled (portal đầu tiên chồng hitbox được chọn). */
  readonly portals: readonly LoadedPortal[];
  readonly parsed: ParsedMap;
}

export function buildLoadedMap(parsed: ParsedMap): LoadedMap {
  if (!isMapId(parsed.mapId)) throw new Error(`Map "${parsed.mapId}" không có trong MAP_IDS`);
  const defaultSpawn = findSpawn(parsed, DEFAULT_SPAWN_NAME);
  if (defaultSpawn === undefined) throw new Error(`Map ${parsed.mapId} thiếu spawn "${DEFAULT_SPAWN_NAME}"`);
  const c = parsed.collision;
  const grid = new CollisionGrid(c.widthTiles, c.heightTiles, c.values);
  const portals = parsed.portals.map((p): LoadedPortal => ({ ...p, box: aabbFromRect(p.x, p.y, p.width, p.height) }));
  return {
    mapId: parsed.mapId,
    displayName: parsed.properties.displayName,
    version: parsed.properties.version,
    widthPx: parsed.widthPx,
    heightPx: parsed.heightPx,
    grid,
    defaultSpawn,
    spawn: (spawnName: string) => findSpawn(parsed, spawnName),
    portals,
    parsed,
  };
}

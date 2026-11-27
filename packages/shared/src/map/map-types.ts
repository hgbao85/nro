// Kiểu dữ liệu map đã parse và hằng số cấu trúc map (MASTER_SPEC.md Phần 5.1, ASSETS.md mục 4.8).
// Server (MapModule) dựng CollisionGrid của physics từ `collision`; module map không import physics.
import type { Facing } from '../protocol/payloads';

export const MapLayer = {
  COLLISION: 'collision', // ẩn: 0 = trống, 1 = rắn, 2 = platform một chiều
  BACKGROUND_DECOR: 'background_decor',
  GROUND: 'ground',
  FOREGROUND_DECOR: 'foreground_decor',
  DECOR: 'decor', // point, property `kind`
  PORTALS: 'portals', // rectangle, `targetMap`, `targetSpawn`, `minLevel`
  SPAWNS: 'spawns', // point, `name`, `facing` (tuỳ chọn)
  ZONES: 'zones', // rectangle, property `type`
} as const;
export type MapLayerName = (typeof MapLayer)[keyof typeof MapLayer];

export const MAP_VISUAL_TILE_LAYERS = [MapLayer.BACKGROUND_DECOR, MapLayer.GROUND, MapLayer.FOREGROUND_DECOR] as const;
export const MAP_TILE_LAYERS = [MapLayer.COLLISION, ...MAP_VISUAL_TILE_LAYERS] as const;
export const MAP_OBJECT_LAYERS = [MapLayer.DECOR, MapLayer.PORTALS, MapLayer.SPAWNS, MapLayer.ZONES] as const;

/** Giá trị ô của layer `collision` (= gid vì `tiles_collision` có firstgid 1). */
export const CollisionCell = { EMPTY: 0, SOLID: 1, ONE_WAY: 2 } as const;
export type CollisionCell = (typeof CollisionCell)[keyof typeof CollisionCell];

export const ZONE_TYPES = ['safe', 'combat'] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

/** `kind` của object decor; texture `decor_{kind}` (ASSETS.md mục 4.5, 4.10). Thêm kind mới thì thêm texture. */
export const DECOR_KINDS = ['tree', 'house', 'sign', 'rock'] as const;
export type DecorKind = (typeof DECOR_KINDS)[number];

/** Mọi map có spawn này (A-81); rơi khỏi đáy map thì về đây (D-38). */
export const DEFAULT_SPAWN_NAME = 'default';
export const DEFAULT_SPAWN_FACING: Facing = 'right';

export interface MapProperties {
  readonly displayName: string;
  readonly bgTheme: string; // `village`, `meadow`
  readonly parallaxFar: string; // texture key `bg_{theme}_far`
  readonly parallaxNear: string; // texture key `bg_{theme}_near`
  readonly music: string; // `bgm_{theme}`
  readonly version: number; // so với `mapVersion` của `map:enter`
}

/** Layer collision theo hàng (row-major): `values[row * widthTiles + col]` ∈ {0, 1, 2}. */
export interface CollisionLayer {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly values: Uint8Array;
}

export interface MapRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Spawn: (x, y) là gốc vật lý của nhân vật (giữa cạnh dưới hitbox, tức chân), đã làm tròn về số nguyên. */
export interface MapSpawn {
  readonly id: number;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly facing: Facing;
}

export interface MapPortal extends MapRect {
  readonly id: number;
  readonly name: string;
  readonly targetMap: string;
  readonly targetSpawn: string;
  readonly minLevel: number;
}

export interface MapZone extends MapRect {
  readonly id: number;
  readonly name: string;
  readonly type: ZoneType;
}

/** Decor: (x, y) là điểm đặt gốc `(0.5, 1)` của sprite. */
export interface MapDecor {
  readonly id: number;
  readonly name: string;
  readonly kind: DecorKind;
  readonly x: number;
  readonly y: number;
}

export interface ParsedMap {
  readonly mapId: string;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tileSize: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly properties: MapProperties;
  readonly collision: CollisionLayer;
  readonly spawns: readonly MapSpawn[];
  readonly portals: readonly MapPortal[];
  readonly zones: readonly MapZone[];
  readonly decor: readonly MapDecor[];
}

/** Một file map cần nạp: `json` là kết quả `JSON.parse` của file `.tmj` (chưa kiểm). */
export interface MapSource {
  readonly mapId: string;
  readonly json: unknown;
}

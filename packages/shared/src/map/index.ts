// Barrel của module map (P1-11). Không import physics: server tự dựng CollisionGrid từ `ParsedMap.collision`.
export * from './map-geometry';
export * from './map-issues';
export * from './map-registry';
export * from './map-types';
export * from './parse-tiled-map';
export * from './tileset-layout';
export * from './validate-map';
export type { TiledMap, TiledObject, TiledProperty, TiledTileset } from './tiled-types';

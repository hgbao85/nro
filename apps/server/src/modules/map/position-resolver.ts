// Vị trí khi nạp nhân vật từ DB (ARCHITECTURE.md mục 12 quy tắc 4, DATABASE.md mục 11.4): `mapId` không có trong
// registry → spawn `default` của DEFAULT_MAP_ID; toạ độ ngoài biên hoặc hitbox chồng tile rắn → spawn `default` của
// chính map đó. Hàm thuần; nơi gọi ghi log `character.position_reset` khi `reset !== null`.
import { DEFAULT_MAP_ID, type Facing, PLAYER_HITBOX_H, PLAYER_HITBOX_W, playerAabb } from '@dw/shared';
import type { LoadedMap } from './loaded-map';
import type { MapLookup } from './map.service';

export type PositionResetReason = 'unknown_map' | 'out_of_bounds' | 'in_solid';

export interface ResolvedPosition {
  map: LoadedMap;
  x: number;
  y: number;
  /** Hướng mặt dạng dây (`'left' | 'right'`). */
  facing: Facing;
  reset: PositionResetReason | null;
}

export interface StoredPosition {
  mapId: string;
  x: number;
  y: number;
  facing: Facing;
}

function atDefaultSpawn(map: LoadedMap, reset: PositionResetReason): ResolvedPosition {
  const s = map.defaultSpawn;
  return { map, x: s.x, y: s.y, facing: s.facing, reset };
}

function isOutOfBounds(map: LoadedMap, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  const halfW = PLAYER_HITBOX_W / 2;
  return x < halfW || x > map.widthPx - halfW || y < PLAYER_HITBOX_H || y > map.heightPx;
}

export function resolveLoadPosition(maps: MapLookup, stored: StoredPosition): ResolvedPosition {
  const map = maps.find(stored.mapId);
  if (map === undefined) return atDefaultSpawn(maps.get(DEFAULT_MAP_ID), 'unknown_map');
  if (isOutOfBounds(map, stored.x, stored.y)) return atDefaultSpawn(map, 'out_of_bounds');
  if (map.grid.overlapsSolid(playerAabb(stored.x, stored.y))) return atDefaultSpawn(map, 'in_solid');
  return { map, x: stored.x, y: stored.y, facing: stored.facing, reset: null };
}

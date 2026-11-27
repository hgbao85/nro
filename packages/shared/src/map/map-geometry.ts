// Hình học trên map đã parse: hitbox người chơi, giao hình chữ nhật, tra ô collision.
// Chỉ dùng cho validate và tra cứu tĩnh; mô phỏng vật lý nằm ở physics/ (stepPlayer).
import { PLAYER_HITBOX_H, PLAYER_HITBOX_W } from '../constants/game';
import type { CollisionLayer, MapRect, MapSpawn, ParsedMap } from './map-types';
import { CollisionCell } from './map-types';

/** Hitbox 20×44 với gốc (x, y) ở giữa cạnh dưới (chân). */
export function playerHitboxAt(x: number, y: number): MapRect {
  return { x: x - PLAYER_HITBOX_W / 2, y: y - PLAYER_HITBOX_H, width: PLAYER_HITBOX_W, height: PLAYER_HITBOX_H };
}

/** Giao nhau thật sự (chỉ chạm cạnh không tính). */
export function rectsOverlap(a: MapRect, b: MapRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function rectInside(inner: MapRect, outer: MapRect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

/** Giá trị collision tại ô; ngoài map coi là trống. */
export function collisionAt(layer: CollisionLayer, col: number, row: number): number {
  if (col < 0 || row < 0 || col >= layer.widthTiles || row >= layer.heightTiles) return CollisionCell.EMPTY;
  return layer.values[row * layer.widthTiles + col] ?? CollisionCell.EMPTY;
}

/** Các giá trị collision khác 0 mà hình chữ nhật chồng lên (theo khoảng nửa mở). */
export function collisionValuesInRect(layer: CollisionLayer, rect: MapRect, tileSize: number): Set<number> {
  const found = new Set<number>();
  const c0 = Math.floor(rect.x / tileSize);
  const c1 = Math.ceil((rect.x + rect.width) / tileSize) - 1;
  const r0 = Math.floor(rect.y / tileSize);
  const r1 = Math.ceil((rect.y + rect.height) / tileSize) - 1;
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      const v = collisionAt(layer, col, row);
      if (v !== CollisionCell.EMPTY) found.add(v);
    }
  }
  return found;
}

/** Chân nhân vật đặt đúng mặt trên của một ô rắn hoặc platform ngay dưới hitbox. */
export function isStandingOnGround(map: ParsedMap, x: number, y: number): boolean {
  if (y % map.tileSize !== 0) return false;
  const row = y / map.tileSize;
  const box = playerHitboxAt(x, y);
  const c0 = Math.floor(box.x / map.tileSize);
  const c1 = Math.ceil((box.x + box.width) / map.tileSize) - 1;
  for (let col = c0; col <= c1; col++) {
    if (collisionAt(map.collision, col, row) !== CollisionCell.EMPTY) return true;
  }
  return false;
}

export function mapBounds(map: ParsedMap): MapRect {
  return { x: 0, y: 0, width: map.widthPx, height: map.heightPx };
}

export function findSpawn(map: ParsedMap, name: string): MapSpawn | undefined {
  return map.spawns.find((s) => s.name === name);
}

// Kiểm vùng đặt nhân vật của spec trên lưới collision thật của map bằng code của @dw/shared: đọc file
// `.tmj` trong `packages/shared/content/maps`, parse bằng `parseTiledMap` dùng chung, rồi xác nhận một đoạn x có nền
// rắn liên tục ở đúng cao độ y và thân nhân vật không chạm ô rắn nào (đi bộ qua được, không hố, không tường).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MapId } from '../../packages/shared/src/map/map-registry';
import type { ParsedMap } from '../../packages/shared/src/map/map-types';

const loadShared = createRequire(import.meta.url);
const parser = loadShared(
  '../../packages/shared/src/map/parse-tiled-map',
) as typeof import('../../packages/shared/src/map/parse-tiled-map');
const geometry = loadShared(
  '../../packages/shared/src/map/map-geometry',
) as typeof import('../../packages/shared/src/map/map-geometry');
const types = loadShared(
  '../../packages/shared/src/map/map-types',
) as typeof import('../../packages/shared/src/map/map-types');

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MAPS_DIR = path.join(REPO_ROOT, 'packages', 'shared', 'content', 'maps');

const cache = new Map<string, ParsedMap>();

export function loadParsedMap(mapId: MapId): ParsedMap {
  const cached = cache.get(mapId);
  if (cached !== undefined) return cached;
  const json: unknown = JSON.parse(readFileSync(path.join(MAPS_DIR, `${mapId}.tmj`), 'utf8'));
  const result = parser.parseTiledMap(mapId, json);
  if (!result.ok) throw new Error(`Không parse được ${mapId}.tmj: ${result.issues.length} lỗi`);
  cache.set(mapId, result.map);
  return result.map;
}

/** Ném lỗi nếu trong [x0, x1] có điểm (bước 4 px) không đứng được trên nền rắn ở cao độ `y` hoặc thân chạm ô rắn. */
export function assertFlatGround(mapId: MapId, x0: number, x1: number, y: number): void {
  const map = loadParsedMap(mapId);
  const row = y / map.tileSize;
  if (!Number.isInteger(row)) throw new Error(`${mapId}: y = ${y} không nằm trên mép ô`);
  for (let x = x0; x <= x1; x += 4) {
    const box = geometry.playerHitboxAt(x, y);
    const c0 = Math.floor(box.x / map.tileSize);
    const c1 = Math.ceil((box.x + box.width) / map.tileSize) - 1;
    let solidBelow = false;
    for (let col = c0; col <= c1; col += 1) {
      if (geometry.collisionAt(map.collision, col, row) === types.CollisionCell.SOLID) solidBelow = true;
    }
    const body = geometry.collisionValuesInRect(map.collision, box, map.tileSize);
    if (!solidBelow || body.has(types.CollisionCell.SOLID)) {
      throw new Error(`${mapId}: x = ${x}, y = ${y} không phải nền rắn đi được (vùng đặt của spec sai)`);
    }
  }
}

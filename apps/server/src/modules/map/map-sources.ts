// Đọc file map Tiled (.tmj) của `@dw/shared/content/maps/` theo MAP_FILES. Hàm thuần (không Nest) để module nhân vật
// (spawn khởi đầu), seed bot và fixture test dùng chung mà không phải dựng MapModule. MapModule nhận nguồn qua token
// MAP_SOURCES (test có thể thay bằng bản .tmj đã sửa, cùng MAP_IDS).
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { MAP_FILES, MAP_IDS, type MapSource } from '@dw/shared';

/** Token DI: `readonly MapSource[]` mà MapService parse + validate lúc khởi động. */
export const MAP_SOURCES = Symbol('MAP_SOURCES');

/** Thư mục `content/maps` của package `@dw/shared` (export `./content/*`, `./package.json`). */
export function sharedMapsDir(): string {
  return path.join(path.dirname(require.resolve('@dw/shared/package.json')), 'content', 'maps');
}

export function readMapSources(dir: string = sharedMapsDir()): MapSource[] {
  return MAP_IDS.map((mapId) => ({
    mapId,
    json: JSON.parse(readFileSync(path.join(dir, MAP_FILES[mapId]), 'utf8')) as unknown,
  }));
}

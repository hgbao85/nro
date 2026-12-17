// Dải hoạt động của bot (`--spread`, P1-53): tâm = spawn `default` của map, bề rộng = spread px. Dải được dời để cách
// mép map ≥ 32 px và cách mọi portal ≥ 96 px (bot không vô tình qua map khác); khoảng trống không đủ thì dải bị cắt
// còn đúng khoảng trống quanh tâm. Map đọc từ file .tmj của `@dw/shared` như server (`map-sources.ts`).
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import {
  createMapRegistry,
  DEFAULT_SPAWN_NAME,
  findSpawn,
  MAP_FILES,
  MAP_IDS,
  type MapId,
  type MapRegistry,
  type ParsedMap,
} from '@dw/shared';

/** Khoảng cách tối thiểu từ dải tới mép map (px). */
export const BAND_EDGE_MARGIN_PX = 32;
/** Khoảng cách tối thiểu từ dải tới cạnh portal (px). */
export const BAND_PORTAL_MARGIN_PX = 96;

export interface Band {
  mapId: string;
  /** x spawn `default` (tâm mong muốn). */
  center: number;
  min: number;
  max: number;
  /** true khi khoảng trống quanh tâm hẹp hơn spread nên dải bị cắt. */
  clamped: boolean;
  spawn: { x: number; y: number };
}

/** Thư mục `content/maps` của `@dw/shared`. */
export function sharedMapsDir(): string {
  return path.join(path.dirname(require.resolve('@dw/shared/package.json')), 'content', 'maps');
}

/** Parse + validate đủ bộ map (cùng code với server); ném lỗi nếu file map hỏng. */
export function loadMapRegistry(dir: string = sharedMapsDir()): MapRegistry {
  return createMapRegistry(
    MAP_IDS.map((mapId: MapId) => ({
      mapId,
      json: JSON.parse(readFileSync(path.join(dir, MAP_FILES[mapId]), 'utf8')) as unknown,
    })),
  );
}

interface Interval {
  lo: number;
  hi: number;
}

/** Khoảng x liên tục quanh `x` không chạm mép map (trừ lề) và không chạm vùng cấm quanh portal. */
function freeIntervalAround(map: ParsedMap, x: number): Interval {
  let lo = BAND_EDGE_MARGIN_PX;
  let hi = map.widthPx - BAND_EDGE_MARGIN_PX;
  for (const portal of map.portals) {
    const left = portal.x - BAND_PORTAL_MARGIN_PX;
    const right = portal.x + portal.width + BAND_PORTAL_MARGIN_PX;
    if (x >= left && x <= right) {
      throw new Error(`Spawn ${DEFAULT_SPAWN_NAME} của ${map.mapId} nằm quá gần portal "${portal.name}".`);
    }
    if (right < x) lo = Math.max(lo, right);
    else hi = Math.min(hi, left);
  }
  if (x < lo || x > hi) throw new Error(`Spawn ${DEFAULT_SPAWN_NAME} của ${map.mapId} nằm sát mép map.`);
  return { lo, hi };
}

export function computeBand(map: ParsedMap, spreadPx: number): Band {
  const spawn = findSpawn(map, DEFAULT_SPAWN_NAME);
  if (spawn === undefined) throw new Error(`Map ${map.mapId} không có spawn ${DEFAULT_SPAWN_NAME}.`);
  const free = freeIntervalAround(map, spawn.x);
  const room = free.hi - free.lo;
  const base = { mapId: map.mapId, center: spawn.x, spawn: { x: spawn.x, y: spawn.y } };
  if (spreadPx >= room) return { ...base, min: free.lo, max: free.hi, clamped: spreadPx > room };
  const min = Math.min(Math.max(spawn.x - spreadPx / 2, free.lo), free.hi - spreadPx);
  return { ...base, min, max: min + spreadPx, clamped: false };
}

/** Tâm thực của dải (sau khi dời). */
export function bandMid(band: Pick<Band, 'min' | 'max'>): number {
  return (band.min + band.max) / 2;
}

export function insideBand(band: Pick<Band, 'min' | 'max'>, x: number): boolean {
  return x >= band.min && x <= band.max;
}

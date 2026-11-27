// Mô tả một map ở mức thiết kế (cột địa hình, platform, object). Bộ sinh biến nó thành Tiled JSON.
import type { DecorKind, MapProperties, ZoneType } from '../../../src/map/map-types';
import type { ThemeTile } from '../../../src/map/tileset-layout';

export interface PlatformSpec {
  readonly row: number; // hàng ô của platform một chiều (mặt trên = row × 32)
  readonly from: number; // cột đầu (kể cả)
  readonly to: number; // cột cuối (kể cả)
}

export interface TilePlacement {
  readonly col: number;
  readonly row: number;
  readonly tile: ThemeTile;
}

export interface SpawnSpec {
  readonly name: string;
  readonly col: number; // spawn đặt ở giữa cột, chân trên mặt đất của cột
  readonly facing: 'left' | 'right';
}

export interface PortalSpec {
  readonly name: string;
  readonly col: number; // cột trái của vùng portal (rộng 2 ô, cao 3 ô, đáy trên mặt đất)
  readonly targetMap: string;
  readonly targetSpawn: string;
  readonly minLevel: number;
}

export interface ZoneSpec {
  readonly name: string;
  readonly type: ZoneType;
  readonly fromCol: number;
  readonly toCol: number; // kể cả; vùng phủ hết chiều cao map
}

export interface DecorSpec {
  readonly kind: DecorKind;
  readonly col: number; // đặt ở giữa cột, trên mặt đất của cột
}

export interface MapDesign {
  readonly mapId: string;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly properties: MapProperties;
  /** Hàng mặt đất của từng cột (đất rắn từ hàng đó tới đáy); `null` = hố, rơi khỏi đáy map. */
  readonly surface: readonly (number | null)[];
  /** Đoạn cột có mặt đường lát (ô PATH_TOP thay GROUND_TOP). */
  readonly paved: readonly (readonly [number, number])[];
  readonly platforms: readonly PlatformSpec[];
  readonly backDecor: readonly TilePlacement[];
  readonly frontDecor: readonly TilePlacement[];
  readonly spawns: readonly SpawnSpec[];
  readonly portals: readonly PortalSpec[];
  readonly zones: readonly ZoneSpec[];
  readonly decor: readonly DecorSpec[];
}

/** Dựng mảng mặt đất theo các đoạn [cột đầu, cột cuối, hàng] (đoạn sau ghi đè đoạn trước). */
export function surfaceFromSegments(
  widthTiles: number,
  segments: readonly (readonly [number, number, number | null])[],
): (number | null)[] {
  const surface: (number | null)[] = new Array<number | null>(widthTiles).fill(null);
  for (const [from, to, row] of segments) {
    for (let col = from; col <= to; col++) surface[col] = row;
  }
  return surface;
}

/** Hash số nguyên tất định (không dùng Math.random) để rải decor tile. */
export function hashCol(col: number, salt: number): number {
  let h = (col * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

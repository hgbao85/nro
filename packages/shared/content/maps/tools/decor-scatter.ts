// Rải ô decor (cỏ, hoa, sỏi, bụi) ngay trên mặt đất một cách tất định theo hash của cột.
import type { ThemeTile } from '../../../src/map/tileset-layout';
import { hashCol, type TilePlacement } from './map-design';

export interface ScatterOptions {
  readonly salt: number;
  /** [ô, ngưỡng phần trăm luỹ tiến]: ví dụ [[GRASS, 20], [FLOWERS, 30]] = 20% cỏ, 10% hoa. */
  readonly table: readonly (readonly [ThemeTile, number])[];
  /** Cột không rải (đường lát, quanh spawn/portal, chỗ đã có decor khác). */
  readonly skip?: (col: number) => boolean;
}

export function scatterOnSurface(surface: readonly (number | null)[], options: ScatterOptions): TilePlacement[] {
  const out: TilePlacement[] = [];
  surface.forEach((top, col) => {
    if (top === null || top < 1 || options.skip?.(col) === true) return;
    const roll = hashCol(col, options.salt) % 100;
    const hit = options.table.find(([, limit]) => roll < limit);
    if (hit !== undefined) out.push({ col, row: top - 1, tile: hit[0] });
  });
  return out;
}

/** Dải ô liên tiếp cùng loại trên mặt đất (ví dụ hàng rào). */
export function rowOnSurface(
  surface: readonly (number | null)[],
  from: number,
  to: number,
  tile: ThemeTile,
): TilePlacement[] {
  const out: TilePlacement[] = [];
  for (let col = from; col <= to; col++) {
    const top = surface[col];
    if (top === undefined || top === null) throw new Error(`Cột ${col} không có mặt đất để đặt decor`);
    out.push({ col, row: top - 1, tile });
  }
  return out;
}

export function inRanges(col: number, ranges: readonly (readonly [number, number])[]): boolean {
  return ranges.some(([from, to]) => col >= from && col <= to);
}

// Vẽ địa hình của MapDesign thành 4 lưới tile: collision (0/1/2) và 3 layer hiển thị (gid của tiles_{theme}).
// Layer ground luôn khớp collision (ASSETS.md mục 4.8): có ô hiển thị đúng ở chỗ có collision.
import { CollisionCell } from '../../../src/map/map-types';
import type { ThemeTile } from '../../../src/map/tileset-layout';
import { ThemeTile as T, themeTileGid } from '../../../src/map/tileset-layout';
import type { MapDesign, TilePlacement } from './map-design';

export class TileGrid {
  readonly data: number[];

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Array<number>(width * height).fill(0);
  }

  get(col: number, row: number): number {
    if (col < 0 || row < 0 || col >= this.width || row >= this.height) return 0;
    return this.data[row * this.width + col] ?? 0;
  }

  set(col: number, row: number, value: number): void {
    if (col < 0 || row < 0 || col >= this.width || row >= this.height) {
      throw new Error(`Ô (${col}, ${row}) nằm ngoài lưới ${this.width}×${this.height}`);
    }
    this.data[row * this.width + col] = value;
  }
}

export interface PaintedLayers {
  readonly collision: TileGrid;
  readonly backgroundDecor: TileGrid;
  readonly ground: TileGrid;
  readonly foregroundDecor: TileGrid;
}

/** Mặt đất của cột; ngoài map coi như vách liền (tường vô hình) để mép map không bị vẽ thành vách hở. */
function surfaceAt(design: MapDesign, col: number): number | null {
  if (col < 0 || col >= design.widthTiles) return 0;
  return design.surface[col] ?? null;
}

/** Ô (col, row) của cột kề `side` có trống không. */
function openBeside(design: MapDesign, col: number, row: number, side: -1 | 1): boolean {
  const s = surfaceAt(design, col + side);
  return s === null || s > row;
}

function groundTile(design: MapDesign, col: number, row: number, top: number, paved: boolean): ThemeTile {
  const openLeft = openBeside(design, col, row, -1);
  const openRight = openBeside(design, col, row, 1);
  if (row === top) {
    if (openLeft && !openRight) return T.GROUND_TOP_LEFT;
    if (openRight && !openLeft) return T.GROUND_TOP_RIGHT;
    return paved ? T.PATH_TOP : T.GROUND_TOP;
  }
  if (openLeft && !openRight) return T.GROUND_SIDE_LEFT;
  if (openRight && !openLeft) return T.GROUND_SIDE_RIGHT;
  return row - top >= 2 ? T.GROUND_DEEP : T.GROUND_FILL;
}

function isPaved(design: MapDesign, col: number): boolean {
  return design.paved.some(([from, to]) => col >= from && col <= to);
}

function placeDecorTiles(grid: TileGrid, placements: readonly TilePlacement[], collision: TileGrid): void {
  for (const p of placements) {
    if (collision.get(p.col, p.row) !== CollisionCell.EMPTY) {
      throw new Error(`Decor tile tại (${p.col}, ${p.row}) nằm trong ô có collision`);
    }
    grid.set(p.col, p.row, themeTileGid(p.tile));
  }
}

export function paintLayers(design: MapDesign): PaintedLayers {
  const { widthTiles: w, heightTiles: h } = design;
  const collision = new TileGrid(w, h);
  const ground = new TileGrid(w, h);
  for (let col = 0; col < w; col++) {
    const top = surfaceAt(design, col);
    if (top === null) continue;
    const paved = isPaved(design, col);
    for (let row = top; row < h; row++) {
      collision.set(col, row, CollisionCell.SOLID);
      ground.set(col, row, themeTileGid(groundTile(design, col, row, top, paved)));
    }
  }
  for (const p of design.platforms) {
    for (let col = p.from; col <= p.to; col++) {
      if (collision.get(col, p.row) !== CollisionCell.EMPTY) {
        throw new Error(`Platform hàng ${p.row} chồng lên địa hình ở cột ${col}`);
      }
      const tile = col === p.from ? T.PLATFORM_LEFT : col === p.to ? T.PLATFORM_RIGHT : T.PLATFORM_MID;
      collision.set(col, p.row, CollisionCell.ONE_WAY);
      ground.set(col, p.row, themeTileGid(tile));
    }
  }
  const backgroundDecor = new TileGrid(w, h);
  const foregroundDecor = new TileGrid(w, h);
  placeDecorTiles(backgroundDecor, design.backDecor, collision);
  placeDecorTiles(foregroundDecor, design.frontDecor, collision);
  return { collision, backgroundDecor, ground, foregroundDecor };
}

/** Hàng mặt đất của cột, báo lỗi nếu cột là hố (dùng để đặt spawn, portal, decor). */
export function requireSurface(design: MapDesign, col: number, what: string): number {
  const top = design.surface[col];
  if (top === undefined || top === null) throw new Error(`${what}: cột ${col} của ${design.mapId} không có mặt đất`);
  return top;
}

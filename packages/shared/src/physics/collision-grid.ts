// Lưới va chạm theo tile, dựng từ layer `collision` của file .tmj (MASTER_SPEC.md Phần 5, ASSETS.md mục 3).
// Mã ô: 0 = trống, 1 = rắn, 2 = platform một chiều (tileset `tiles_collision` có firstgid = 1).

import { TILE_SIZE } from '../constants';
import type { Aabb } from './aabb';

export const TileKind = { EMPTY: 0, SOLID: 1, ONE_WAY: 2 } as const;
export type TileKind = (typeof TileKind)[keyof typeof TileKind];

/** Ký tự dùng cho lưới dạng chữ (test, fixture): `.` trống, `#` rắn, `=` platform một chiều. */
const ASCII_TILES: Readonly<Record<string, TileKind>> = {
  '.': TileKind.EMPTY,
  '#': TileKind.SOLID,
  '=': TileKind.ONE_WAY,
};

function isTileKind(v: number | undefined): v is TileKind {
  return v === TileKind.EMPTY || v === TileKind.SOLID || v === TileKind.ONE_WAY;
}

/**
 * Lưới va chạm bất biến.
 * - `new CollisionGrid(widthTiles, heightTiles, tiles)`: `tiles` theo hàng (row-major), dài `widthTiles × heightTiles`,
 *   mỗi giá trị thuộc {0, 1, 2}; sai thì ném `RangeError`. Mảng được sao chép, sửa mảng gốc sau đó không ảnh hưởng lưới.
 * - Ngoài biên: cột < 0 hoặc ≥ `widthTiles` là rắn ở mọi hàng (tường vô hình hai bên mép map);
 *   hàng < 0 hoặc ≥ `heightTiles` (trong phạm vi cột) là trống, nên có thể rơi khỏi đáy map.
 */
export class CollisionGrid {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;
  private readonly tiles: Uint8Array;

  constructor(widthTiles: number, heightTiles: number, tiles: Uint8Array | readonly number[]) {
    if (!Number.isInteger(widthTiles) || widthTiles <= 0 || !Number.isInteger(heightTiles) || heightTiles <= 0) {
      throw new RangeError(`CollisionGrid: kích thước không hợp lệ ${widthTiles}×${heightTiles}`);
    }
    if (tiles.length !== widthTiles * heightTiles) {
      throw new RangeError(`CollisionGrid: cần ${widthTiles * heightTiles} ô, nhận ${tiles.length}`);
    }
    const copy = new Uint8Array(tiles.length);
    for (let i = 0; i < tiles.length; i++) {
      const v = tiles[i];
      if (!isTileKind(v)) throw new RangeError(`CollisionGrid: ô thứ ${i} có giá trị ${String(v)}, chỉ nhận 0, 1, 2`);
      copy[i] = v;
    }
    this.widthTiles = widthTiles;
    this.heightTiles = heightTiles;
    this.widthPx = widthTiles * TILE_SIZE;
    this.heightPx = heightTiles * TILE_SIZE;
    this.tiles = copy;
  }

  /** Dựng lưới từ các hàng chữ cùng độ dài (`.` `#` `=`). Dùng cho test và fixture vật lý. */
  static fromAscii(rows: readonly string[]): CollisionGrid {
    const width = rows[0]?.length ?? 0;
    const tiles: number[] = [];
    rows.forEach((row, r) => {
      if (row.length !== width)
        throw new RangeError(`CollisionGrid.fromAscii: hàng ${r} dài ${row.length}, cần ${width}`);
      for (const ch of row) {
        const kind = ASCII_TILES[ch];
        if (kind === undefined) throw new RangeError(`CollisionGrid.fromAscii: ký tự lạ "${ch}" ở hàng ${r}`);
        tiles.push(kind);
      }
    });
    return new CollisionGrid(width, rows.length, tiles);
  }

  /** Mã ô tại cột/hàng (số nguyên), theo quy ước ngoài biên ở trên. */
  tileAt(col: number, row: number): TileKind {
    if (col < 0 || col >= this.widthTiles) return TileKind.SOLID;
    if (row < 0 || row >= this.heightTiles) return TileKind.EMPTY;
    const v = this.tiles[row * this.widthTiles + col];
    return isTileKind(v) ? v : TileKind.EMPTY;
  }

  /** Mã ô chứa điểm pixel (x, y). */
  tileAtPixel(x: number, y: number): TileKind {
    return this.tileAt(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
  }

  /** Hộp có chồng lên ô rắn nào không (kể cả tường vô hình ngoài biên). Platform một chiều không tính. */
  overlapsSolid(box: Aabb): boolean {
    const colStart = Math.floor(box.left / TILE_SIZE);
    const colEnd = Math.ceil(box.right / TILE_SIZE) - 1;
    const rowStart = Math.floor(box.top / TILE_SIZE);
    const rowEnd = Math.ceil(box.bottom / TILE_SIZE) - 1;
    for (let row = rowStart; row <= rowEnd; row++) {
      for (let col = colStart; col <= colEnd; col++) {
        if (this.tileAt(col, row) === TileKind.SOLID) return true;
      }
    }
    return false;
  }
}

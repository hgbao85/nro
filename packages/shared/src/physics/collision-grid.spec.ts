import { describe, expect, it } from 'vitest';
import { aabbFromRect, playerAabb } from './aabb';
import { CollisionGrid, TileKind } from './collision-grid';

describe('CollisionGrid constructor', () => {
  it('nhận mảng number[] row-major như layer collision của Tiled', () => {
    const grid = new CollisionGrid(3, 2, [0, 1, 2, 2, 0, 1]);
    expect(grid.widthTiles).toBe(3);
    expect(grid.heightTiles).toBe(2);
    expect(grid.widthPx).toBe(96);
    expect(grid.heightPx).toBe(64);
    expect(grid.tileAt(0, 0)).toBe(TileKind.EMPTY);
    expect(grid.tileAt(1, 0)).toBe(TileKind.SOLID);
    expect(grid.tileAt(2, 0)).toBe(TileKind.ONE_WAY);
    expect(grid.tileAt(0, 1)).toBe(TileKind.ONE_WAY);
    expect(grid.tileAt(2, 1)).toBe(TileKind.SOLID);
  });

  it('nhận Uint8Array và sao chép dữ liệu', () => {
    const data = new Uint8Array([1, 0, 0, 2]);
    const grid = new CollisionGrid(2, 2, data);
    data[0] = 0;
    expect(grid.tileAt(0, 0)).toBe(TileKind.SOLID);
    expect(grid.tileAt(1, 1)).toBe(TileKind.ONE_WAY);
  });

  it('từ chối kích thước sai, độ dài sai và giá trị ngoài 0..2', () => {
    expect(() => new CollisionGrid(0, 1, [])).toThrow(RangeError);
    expect(() => new CollisionGrid(2, -1, [])).toThrow(RangeError);
    expect(() => new CollisionGrid(1.5, 2, [0, 0, 0])).toThrow(RangeError);
    expect(() => new CollisionGrid(2, 2, [0, 0, 0])).toThrow(/cần 4 ô/);
    expect(() => new CollisionGrid(2, 1, [0, 3])).toThrow(/ô thứ 1/);
    expect(() => new CollisionGrid(1, 1, [-1])).toThrow(RangeError);
  });
});

describe('CollisionGrid.fromAscii', () => {
  it('đọc . # =', () => {
    const grid = CollisionGrid.fromAscii(['.#=', '=#.']);
    expect(grid.widthTiles).toBe(3);
    expect(grid.heightTiles).toBe(2);
    expect([grid.tileAt(0, 0), grid.tileAt(1, 0), grid.tileAt(2, 0)]).toEqual([0, 1, 2]);
    expect([grid.tileAt(0, 1), grid.tileAt(1, 1), grid.tileAt(2, 1)]).toEqual([2, 1, 0]);
  });

  it('từ chối hàng lệch độ dài, ký tự lạ và lưới rỗng', () => {
    expect(() => CollisionGrid.fromAscii(['...', '..'])).toThrow(/hàng 1/);
    expect(() => CollisionGrid.fromAscii(['.x.'])).toThrow(/ký tự lạ/);
    expect(() => CollisionGrid.fromAscii([])).toThrow(RangeError);
  });
});

describe('CollisionGrid ngoài biên', () => {
  const grid = CollisionGrid.fromAscii(['...', '...']);

  it('cột ngoài biên là rắn ở mọi hàng (tường vô hình hai bên)', () => {
    for (const row of [-5, 0, 1, 2, 50]) {
      expect(grid.tileAt(-1, row)).toBe(TileKind.SOLID);
      expect(grid.tileAt(3, row)).toBe(TileKind.SOLID);
    }
  });

  it('hàng ngoài biên trên/dưới là trống', () => {
    expect(grid.tileAt(1, -1)).toBe(TileKind.EMPTY);
    expect(grid.tileAt(1, 2)).toBe(TileKind.EMPTY);
    expect(grid.tileAt(1, 100)).toBe(TileKind.EMPTY);
  });

  it('chỉ số không nguyên trả về trống', () => {
    expect(grid.tileAt(0.5, 0)).toBe(TileKind.EMPTY);
  });
});

describe('CollisionGrid.tileAtPixel và overlapsSolid', () => {
  const grid = CollisionGrid.fromAscii(['....', '.#=.', '....']);

  it('tileAtPixel đổi pixel sang ô', () => {
    expect(grid.tileAtPixel(40, 40)).toBe(TileKind.SOLID);
    expect(grid.tileAtPixel(32, 32)).toBe(TileKind.SOLID);
    expect(grid.tileAtPixel(31.99, 40)).toBe(TileKind.EMPTY);
    expect(grid.tileAtPixel(70, 50)).toBe(TileKind.ONE_WAY);
    expect(grid.tileAtPixel(-1, 10)).toBe(TileKind.SOLID);
  });

  it('overlapsSolid: chồng tile rắn hoặc tường ngoài biên, bỏ qua platform một chiều', () => {
    expect(grid.overlapsSolid(aabbFromRect(30, 30, 4, 4))).toBe(true);
    expect(grid.overlapsSolid(aabbFromRect(64, 32, 32, 32))).toBe(false);
    expect(grid.overlapsSolid(aabbFromRect(0, 0, 32, 32))).toBe(false);
    expect(grid.overlapsSolid(aabbFromRect(-4, 0, 8, 8))).toBe(true);
    expect(grid.overlapsSolid(playerAabb(16, 96))).toBe(false);
    expect(grid.overlapsSolid(playerAabb(30, 96))).toBe(true);
  });
});

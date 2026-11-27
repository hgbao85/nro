import { describe, expect, it } from 'vitest';
import { CollisionGrid } from './collision-grid';
import { sweepX, sweepY } from './tile-sweep';

// 8×6 tile, mặt đất hàng 5 (y = 160). Tường rắn 1 tile ở cột 4 hàng 3..4, platform một chiều ở cột 1 hàng 3.
// prettier-ignore
const GRID = CollisionGrid.fromAscii([
  '........',
  '........',
  '........',
  '.=..#...',
  '....#...',
  '########',
]);

describe('sweepX', () => {
  it('dx = 0 thì không đổi', () => {
    expect(sweepX(GRID, 50, 160, 0)).toEqual({ pos: 50, hit: false });
  });

  it('đi tự do khi không có tile rắn', () => {
    expect(sweepX(GRID, 50, 160, 11)).toEqual({ pos: 61, hit: false });
    expect(sweepX(GRID, 61, 160, -11)).toEqual({ pos: 50, hit: false });
  });

  it('không xuyên tường dày 1 tile ở 45 px/bước, cả hai chiều', () => {
    // cạnh phải hitbox ở 120, tường bắt đầu ở 128
    expect(sweepX(GRID, 110, 160, 45)).toEqual({ pos: 118, hit: true });
    // cạnh trái hitbox ở 170, tường kết thúc ở 160
    expect(sweepX(GRID, 180, 160, -45)).toEqual({ pos: 170, hit: true });
  });

  it('đang áp sát tường thì đứng yên', () => {
    expect(sweepX(GRID, 118, 160, 11)).toEqual({ pos: 118, hit: true });
    expect(sweepX(GRID, 170, 160, -11)).toEqual({ pos: 170, hit: true });
  });

  it('platform một chiều không chặn ngang', () => {
    expect(sweepX(GRID, 10, 120, 40)).toEqual({ pos: 50, hit: false });
  });

  it('chỉ xét các hàng hitbox chồng lên: nhảy cao hơn tường thì qua', () => {
    // đáy chân y = 96 = đỉnh tường: hitbox [52, 96) không chồng hàng 3..4
    expect(sweepX(GRID, 110, 96, 45)).toEqual({ pos: 155, hit: false });
  });

  it('cột ngoài biên là tường vô hình', () => {
    expect(sweepX(GRID, 12, 160, -45)).toEqual({ pos: 10, hit: true });
    expect(sweepX(GRID, 240, 160, 45)).toEqual({ pos: 246, hit: true });
  });
});

describe('sweepY', () => {
  it('dy = 0 thì không đổi', () => {
    expect(sweepY(GRID, 50, 100, 0)).toEqual({ pos: 100, hit: false });
  });

  it('rơi xuống đất: dừng đúng mặt trên tile', () => {
    expect(sweepY(GRID, 50, 150, 45)).toEqual({ pos: 160, hit: true });
    expect(sweepY(GRID, 50, 160, 2.25)).toEqual({ pos: 160, hit: true });
  });

  it('không xuyên sàn ở 45 px/bước với mọi độ lệch', () => {
    for (let y = 100; y <= 160; y += 0.25) {
      const r = sweepY(GRID, 200, y, 45);
      expect(r.pos).toBe(Math.min(y + 45, 160));
    }
  });

  it('platform một chiều đỡ khi rơi từ trên xuống', () => {
    expect(sweepY(GRID, 48, 90, 20)).toEqual({ pos: 96, hit: true });
    expect(sweepY(GRID, 48, 96, 2.25)).toEqual({ pos: 96, hit: true });
  });

  it('platform một chiều không đỡ khi đáy chân đầu bước đã thấp hơn mặt platform', () => {
    expect(sweepY(GRID, 48, 100, 20)).toEqual({ pos: 120, hit: false });
  });

  it('đi lên xuyên platform một chiều', () => {
    const grid = CollisionGrid.fromAscii(['....', '.=..', '....', '....', '....', '####']);
    // đỉnh đầu từ 116 lên 56, đi qua mặt dưới platform (y = 64)
    expect(sweepY(grid, 48, 160, -60)).toEqual({ pos: 100, hit: false });
  });

  it('đi lên đụng trần tile rắn: đỉnh đầu dừng ở mặt dưới tile', () => {
    const ceiling = CollisionGrid.fromAscii(['....', '.##.', '....', '....', '####']);
    expect(sweepY(ceiling, 48, 128, -30)).toEqual({ pos: 108, hit: true });
    expect(sweepY(ceiling, 48, 108, -5)).toEqual({ pos: 108, hit: true });
  });

  it('hàng ngoài biên dưới là trống: rơi khỏi đáy map', () => {
    const pit = CollisionGrid.fromAscii(['....', '....']);
    expect(sweepY(pit, 48, 60, 45)).toEqual({ pos: 105, hit: false });
  });

  it('hàng ngoài biên trên là trống: không có trần ở mép trên map', () => {
    const open = CollisionGrid.fromAscii(['....', '....']);
    expect(sweepY(open, 48, 50, -30)).toEqual({ pos: 20, hit: false });
  });
});

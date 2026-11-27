// Quét va chạm theo từng trục cho hitbox người chơi (gốc giữa đáy chân).
// Xét MỌI tile mà cạnh dẫn đầu của hitbox đi qua trong bước, nên không xuyên tường/sàn kể cả ở 45 px/tick.
// Tile đang chồng sẵn lúc đầu bước không chặn (đã nằm trong thì đi ra được). Quét theo chỉ số tăng dần (ARCHITECTURE.md 9.6).

import { PLAYER_HITBOX_H, PLAYER_HITBOX_W, TILE_SIZE } from '../constants';
import { TileKind, type CollisionGrid } from './collision-grid';

const HALF_W = PLAYER_HITBOX_W / 2;

export interface SweepResult {
  /** Toạ độ gốc mới trên trục được quét (x hoặc y). */
  readonly pos: number;
  /** Bị tile chặn (vận tốc trục đó phải về 0). */
  readonly hit: boolean;
}

function columnHasSolid(grid: CollisionGrid, col: number, rowStart: number, rowEnd: number): boolean {
  for (let row = rowStart; row <= rowEnd; row++) {
    if (grid.tileAt(col, row) === TileKind.SOLID) return true;
  }
  return false;
}

function rowBlocks(grid: CollisionGrid, row: number, colStart: number, colEnd: number, falling: boolean): boolean {
  for (let col = colStart; col <= colEnd; col++) {
    const kind = grid.tileAt(col, row);
    if (kind === TileKind.SOLID || (falling && kind === TileKind.ONE_WAY)) return true;
  }
  return false;
}

/**
 * Trục X. Chỉ tile rắn chặn (platform một chiều không chặn ngang); cột ngoài biên là rắn (tường vô hình).
 * Hàng xét: các hàng hitbox [y − 44, y) chồng lên.
 */
export function sweepX(grid: CollisionGrid, x: number, y: number, dx: number): SweepResult {
  if (dx === 0) return { pos: x, hit: false };
  const rowStart = Math.floor((y - PLAYER_HITBOX_H) / TILE_SIZE);
  const rowEnd = Math.ceil(y / TILE_SIZE) - 1;
  if (dx > 0) {
    const right0 = x + HALF_W;
    const colStart = Math.ceil(right0 / TILE_SIZE); // cạnh trái tile ≥ cạnh phải hitbox lúc đầu
    const colEnd = Math.ceil((right0 + dx) / TILE_SIZE) - 1; // cạnh trái tile < cạnh phải hitbox lúc cuối
    for (let col = colStart; col <= colEnd; col++) {
      if (columnHasSolid(grid, col, rowStart, rowEnd)) return { pos: col * TILE_SIZE - HALF_W, hit: true };
    }
    return { pos: x + dx, hit: false };
  }
  const left0 = x - HALF_W;
  const colStart = Math.floor((left0 + dx) / TILE_SIZE); // cạnh phải tile > cạnh trái hitbox lúc cuối
  const colEnd = Math.floor(left0 / TILE_SIZE) - 1; // cạnh phải tile ≤ cạnh trái hitbox lúc đầu
  let hitCol: number | null = null;
  for (let col = colStart; col <= colEnd; col++) {
    if (columnHasSolid(grid, col, rowStart, rowEnd)) hitCol = col; // giữ cột gần nhất (chỉ số lớn nhất)
  }
  return hitCol === null ? { pos: x + dx, hit: false } : { pos: (hitCol + 1) * TILE_SIZE + HALF_W, hit: true };
}

/**
 * Trục Y (hướng xuống), chạy sau trục X với x đã giải va chạm.
 * Đi xuống: tile rắn và platform một chiều đều đỡ; platform chỉ được xét khi mặt trên của nó ≥ đáy chân đầu bước
 * (đáy chân bước trước ≤ mặt platform, MASTER_SPEC.md Phần 5). Đi lên: chỉ tile rắn chặn (đụng trần).
 * Hàng ngoài biên trên/dưới là trống.
 */
export function sweepY(grid: CollisionGrid, x: number, y: number, dy: number): SweepResult {
  if (dy === 0) return { pos: y, hit: false };
  const colStart = Math.floor((x - HALF_W) / TILE_SIZE);
  const colEnd = Math.ceil((x + HALF_W) / TILE_SIZE) - 1;
  if (dy > 0) {
    const rowStart = Math.ceil(y / TILE_SIZE); // mặt trên tile ≥ đáy chân lúc đầu
    const rowEnd = Math.ceil((y + dy) / TILE_SIZE) - 1; // mặt trên tile < đáy chân lúc cuối
    for (let row = rowStart; row <= rowEnd; row++) {
      if (rowBlocks(grid, row, colStart, colEnd, true)) return { pos: row * TILE_SIZE, hit: true };
    }
    return { pos: y + dy, hit: false };
  }
  const top0 = y - PLAYER_HITBOX_H;
  const rowStart = Math.floor((top0 + dy) / TILE_SIZE); // mặt dưới tile > đỉnh đầu lúc cuối
  const rowEnd = Math.floor(top0 / TILE_SIZE) - 1; // mặt dưới tile ≤ đỉnh đầu lúc đầu
  let hitRow: number | null = null;
  for (let row = rowStart; row <= rowEnd; row++) {
    if (rowBlocks(grid, row, colStart, colEnd, false)) hitRow = row; // giữ hàng gần nhất (chỉ số lớn nhất)
  }
  return hitRow === null ? { pos: y + dy, hit: false } : { pos: (hitRow + 1) * TILE_SIZE + PLAYER_HITBOX_H, hit: true };
}

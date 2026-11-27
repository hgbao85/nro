// Kiểm map chơi được (dùng trong test): mô hình ô thận trọng của cú nhảy 106 px (tối đa 3 ô lên) và đi bộ.
// "Ô đứng" (col, row): ô (col, row) có collision (đất hoặc platform), 2 ô phía trên không rắn (hitbox cao 44 px).
import { collisionAt } from '../../../src/map/map-geometry';
import type { ParsedMap } from '../../../src/map/map-types';
import { CollisionCell } from '../../../src/map/map-types';

/**
 * Số cột ngang tối đa (tâm tới tâm) theo số ô nhảy lên; 0 = đi bộ sang ô kề. Tầm thật khi chạy 220 px/s:
 * thời gian còn ở trên mức k ô là (620 + √(620² − 3600·32k)) / 1800 s → 151/139/124/100 px với k = 0..3,
 * cộng ~25 px vì hitbox chỉ cần chồng một phần lên ô; lấy phần nguyên rồi trừ thêm 1 cột làm biên an toàn.
 */
const REACH_BY_RISE = [1, 4, 3, 2] as const;

export interface Reachability {
  /** Chỉ số ô (row × width + col) của mọi ô đứng trên map. */
  readonly standCells: readonly number[];
  /** Ô đứng đi tới được từ ô xuất phát. */
  readonly reachable: ReadonlySet<number>;
  /** Ô đứng từ đó quay về được ô xuất phát (không có chỗ kẹt). */
  readonly canReturn: ReadonlySet<number>;
}

function blocked(map: ParsedMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.widthTiles) return true; // tường vô hình hai bên mép map
  return collisionAt(map.collision, col, row) === CollisionCell.SOLID;
}

export function isStandCell(map: ParsedMap, col: number, row: number): boolean {
  if (col < 0 || col >= map.widthTiles || row < 0 || row >= map.heightTiles) return false;
  return (
    collisionAt(map.collision, col, row) !== CollisionCell.EMPTY &&
    !blocked(map, col, row - 1) &&
    !blocked(map, col, row - 2)
  );
}

/** Rơi thẳng trong cột từ mức chân `feet`: ô có collision đầu tiên đỡ lại; `undefined` = rơi khỏi đáy map. */
function fallFrom(map: ParsedMap, col: number, feet: number): number | undefined {
  for (let row = Math.max(feet, 0); row < map.heightTiles; row++) {
    if (collisionAt(map.collision, col, row) !== CollisionCell.EMPTY) return row;
  }
  return undefined;
}

function horizontalClear(map: ParsedMap, from: number, to: number, feet: number): boolean {
  const step = Math.sign(to - from);
  for (let col = from + step; col !== to + step; col += step) {
    if (blocked(map, col, feet - 1) || blocked(map, col, feet - 2)) return false;
  }
  return true;
}

/** Các ô đứng tới được bằng một lần đi bộ, nhảy (lên ≤ 3 ô, rồi sang ngang, rồi rơi) hoặc rơi khỏi mép. */
export function movesFrom(map: ParsedMap, col: number, row: number): number[] {
  const out: number[] = [];
  REACH_BY_RISE.forEach((reach, rise) => {
    for (let r = row - rise - 2; r <= row - 1; r++) if (blocked(map, col, r)) return;
    const feet = row - rise;
    for (let dc = -reach; dc <= reach; dc++) {
      if (dc === 0 && rise === 0) continue;
      const target = col + dc;
      if (dc !== 0 && !horizontalClear(map, col, target, feet)) continue;
      const land = fallFrom(map, target, feet);
      if (land !== undefined && isStandCell(map, target, land)) out.push(land * map.widthTiles + target);
    }
  });
  return out;
}

function bfs(start: number, edges: ReadonlyMap<number, readonly number[]>): Set<number> {
  const seen = new Set<number>([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const next of edges.get(queue[i] ?? -1) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

export function analyzeReachability(map: ParsedMap, startCol: number, startRow: number): Reachability {
  const standCells: number[] = [];
  const forward = new Map<number, number[]>();
  const backward = new Map<number, number[]>();
  for (let row = 0; row < map.heightTiles; row++) {
    for (let col = 0; col < map.widthTiles; col++) {
      if (!isStandCell(map, col, row)) continue;
      const id = row * map.widthTiles + col;
      standCells.push(id);
      const next = movesFrom(map, col, row);
      forward.set(id, next);
      for (const n of next) backward.set(n, [...(backward.get(n) ?? []), id]);
    }
  }
  const start = startRow * map.widthTiles + startCol;
  return { standCells, reachable: bfs(start, forward), canReturn: bfs(start, backward) };
}

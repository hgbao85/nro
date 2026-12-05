// Chi (tay, chân) vẽ theo khớp: nối vai–khuỷu–nắm đấm hoặc hông–gối–bàn chân bằng đường Bresenham rồi đóng "tem"
// (tay: ô 2×2, chân: dải ngang 3 pixel). Mỗi ô ghi chỉ số tem cuối cùng phủ nó, để bộ tô biết ô ở gốc chi (tay áo),
// sát đầu mút (băng quấn) hay ở đầu mút (nắm đấm, giày). Cel-shading 2 tông: cạnh phải/dưới tối (nguồn sáng trên-trái).
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import type { Point } from './rig';

export interface LimbCell {
  readonly x: number;
  readonly y: number;
  readonly step: number; // chỉ số tem cuối cùng phủ ô này (0 = gốc chi)
}

export interface LimbShape {
  readonly cells: readonly LimbCell[];
  readonly steps: number; // tổng số tem
  has(x: number, y: number): boolean;
}

/** Các điểm nguyên trên đoạn a→b (gồm hai đầu), Bresenham. */
export function linePoints(a: Point, b: Point): Point[] {
  const out: Point[] = [];
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

export type Stamp = (p: Point) => readonly Point[];

/** Tem tay: ô 2×2, điểm khớp là góc trên-trái. */
export const ARM_STAMP: Stamp = (p) => [p, { x: p.x + 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x + 1, y: p.y + 1 }];

/** Tem chân: dải ngang 3 pixel, điểm khớp là cột giữa. */
export const LEG_STAMP: Stamp = (p) => [{ x: p.x - 1, y: p.y }, p, { x: p.x + 1, y: p.y }];

export function traceLimb(joints: readonly Point[], stamp: Stamp): LimbShape {
  const path: Point[] = [];
  for (let i = 0; i + 1 < joints.length; i++) {
    const a = joints[i];
    const b = joints[i + 1];
    if (a === undefined || b === undefined) continue;
    const seg = linePoints(a, b);
    path.push(...(i === 0 ? seg : seg.slice(1)));
  }
  const map = new Map<number, LimbCell>();
  const key = (x: number, y: number): number => (y + 64) * 256 + (x + 64);
  path.forEach((p, step) => {
    for (const c of stamp(p)) map.set(key(c.x, c.y), { x: c.x, y: c.y, step });
  });
  return { cells: [...map.values()], steps: path.length, has: (x, y) => map.has(key(x, y)) };
}

export type CellColor = (cell: LimbCell, limb: LimbShape) => Rgba | undefined;

export function paintCells(img: PixelImage, limb: LimbShape, color: CellColor): void {
  for (const cell of limb.cells) {
    const c = color(cell, limb);
    if (c !== undefined) setPixel(img, cell.x, cell.y, c);
  }
}

/** Ô ở mép tối của chi: không có ô kề bên phải, hoặc là hàng dưới cùng của đoạn nằm ngang. */
export function onShadowEdge(limb: LimbShape, x: number, y: number): boolean {
  return !limb.has(x + 1, y) || (!limb.has(x, y + 1) && limb.has(x, y - 1) && limb.has(x - 1, y));
}

/** Số tem tính từ đầu mút (0 = tem cuối). */
export function fromEnd(cell: LimbCell, limb: LimbShape): number {
  return limb.steps - 1 - cell.step;
}

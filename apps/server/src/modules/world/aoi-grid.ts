// Lưới không gian của một khu (ARCHITECTURE.md mục 10.2): ô AOI_CELL_SIZE × AOI_CELL_SIZE px, mỗi eid nằm đúng một ô.
// Chỉ entity hiển thị (ACTIVE, LINKDEAD) có mặt trong lưới; LOADING bị gỡ khi chuyển map và thêm lại khi kích hoạt.
import { AOI_CELL_SIZE } from '@dw/shared';

/** Dải chỉ số ô hợp lệ cho khoá số: ±32 767 ô (≈ ±16 triệu px), đủ cho mọi map; ngoài dải thì kẹp. */
const CELL_LIMIT = 32_767;
const CELL_SPAN = 2 * CELL_LIMIT + 1;

function clampCell(c: number): number {
  if (Number.isNaN(c)) return 0;
  return Math.min(CELL_LIMIT, Math.max(-CELL_LIMIT, c));
}

function cellKey(cx: number, cy: number): number {
  return (cx + CELL_LIMIT) * CELL_SPAN + (cy + CELL_LIMIT);
}

export class AoiGrid {
  private readonly cells = new Map<number, Set<number>>();
  private readonly keyOf = new Map<number, number>();

  constructor(readonly cellSize: number = AOI_CELL_SIZE) {}

  /** Thêm hoặc dời eid sang ô chứa điểm (x, y). */
  upsert(eid: number, x: number, y: number): void {
    const key = cellKey(this.cellIndex(x), this.cellIndex(y));
    const current = this.keyOf.get(eid);
    if (current === key) return;
    if (current !== undefined) this.detach(eid, current);
    let cell = this.cells.get(key);
    if (cell === undefined) {
      cell = new Set();
      this.cells.set(key, cell);
    }
    cell.add(eid);
    this.keyOf.set(eid, key);
  }

  remove(eid: number): void {
    const current = this.keyOf.get(eid);
    if (current === undefined) return;
    this.detach(eid, current);
    this.keyOf.delete(eid);
  }

  has(eid: number): boolean {
    return this.keyOf.has(eid);
  }

  get size(): number {
    return this.keyOf.size;
  }

  /**
   * Mọi eid nằm trong các ô phủ hình chữ nhật [left, right] × [top, bottom] (biên tính cả hai đầu). Kết quả theo ô,
   * có thể gồm eid ngoài hình chữ nhật: người gọi tự so dx, dy thật. `out` được xoá rồi điền lại, và được trả về.
   */
  query(left: number, top: number, right: number, bottom: number, out: number[]): number[] {
    out.length = 0;
    const c0 = this.cellIndex(left);
    const c1 = this.cellIndex(right);
    const r0 = this.cellIndex(top);
    const r1 = this.cellIndex(bottom);
    for (let cx = c0; cx <= c1; cx++) {
      for (let cy = r0; cy <= r1; cy++) {
        const cell = this.cells.get(cellKey(cx, cy));
        if (cell !== undefined) for (const eid of cell) out.push(eid);
      }
    }
    return out;
  }

  private cellIndex(v: number): number {
    return clampCell(Math.floor(v / this.cellSize));
  }

  private detach(eid: number, key: number): void {
    const cell = this.cells.get(key);
    if (cell === undefined) return;
    cell.delete(eid);
    if (cell.size === 0) this.cells.delete(key);
  }
}

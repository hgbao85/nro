import { AOI_CELL_SIZE } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { AoiGrid } from './aoi-grid';

const sorted = (xs: number[]): number[] => [...xs].sort((a, b) => a - b);

describe('AoiGrid (ARCHITECTURE.md mục 10.2)', () => {
  it('ô mặc định 512 px; upsert/has/remove', () => {
    const g = new AoiGrid();
    expect(g.cellSize).toBe(AOI_CELL_SIZE);
    g.upsert(1, 10, 10);
    expect(g.has(1)).toBe(true);
    expect(g.size).toBe(1);
    g.remove(1);
    g.remove(1);
    expect(g.has(1)).toBe(false);
    expect(g.size).toBe(0);
    expect(g.query(-1e6, -1e6, 1e6, 1e6, [])).toEqual([]);
  });

  it('query trả eid của các ô phủ hình chữ nhật, biên tính cả hai đầu', () => {
    const g = new AoiGrid();
    g.upsert(1, 100, 100); // ô (0, 0)
    g.upsert(2, 600, 100); // ô (1, 0)
    g.upsert(3, 1100, 100); // ô (2, 0)
    g.upsert(4, 100, 600); // ô (0, 1)
    expect(sorted(g.query(0, 0, 511, 511, []))).toEqual([1]);
    expect(sorted(g.query(0, 0, 512, 0, []))).toEqual([1, 2]);
    expect(sorted(g.query(500, 0, 1100, 0, []))).toEqual([1, 2, 3]);
    expect(sorted(g.query(0, 0, 0, 512, []))).toEqual([1, 4]);
  });

  it('dời ô khi di chuyển, không nhân đôi', () => {
    const g = new AoiGrid();
    g.upsert(7, 100, 100);
    g.upsert(7, 120, 130); // cùng ô
    g.upsert(7, 2000, 100); // ô (3, 0)
    expect(g.query(0, 0, 511, 511, [])).toEqual([]);
    expect(g.query(1536, 0, 2047, 511, [])).toEqual([7]);
    expect(g.size).toBe(1);
  });

  it('toạ độ âm (nhảy quá mép trên map) vẫn đúng ô', () => {
    const g = new AoiGrid();
    g.upsert(5, 100, -10);
    expect(g.query(0, 0, 511, 511, [])).toEqual([]);
    expect(g.query(0, -1, 511, -1, [])).toEqual([5]);
  });

  it('`out` được xoá trước khi điền và được trả về', () => {
    const g = new AoiGrid(100);
    g.upsert(9, 50, 50);
    const out = [42, 43];
    expect(g.query(0, 0, 99, 99, out)).toBe(out);
    expect(out).toEqual([9]);
  });
});

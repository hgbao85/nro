import { RECONCILE_SMOOTH_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { VisualOffset } from './visual-offset';

describe('VisualOffset', () => {
  it('giảm tuyến tính về 0 trong RECONCILE_SMOOTH_MS: 10 → 5 (50 ms) → 0 (100 ms)', () => {
    expect(RECONCILE_SMOOTH_MS).toBe(100);
    const o = new VisualOffset();
    const out = { x: 0, y: 0 };
    o.add(10, -4, 1_000);
    expect(o.current(1_000, out)).toEqual({ x: 10, y: -4 });
    expect(o.current(1_050, out).x).toBeCloseTo(5, 9);
    expect(o.current(1_050, out).y).toBeCloseTo(-2, 9);
    expect(o.current(1_100, out)).toEqual({ x: 0, y: 0 });
    expect(o.current(5_000, out)).toEqual({ x: 0, y: 0 });
  });

  it('cộng dồn phần còn lại tại thời điểm cộng, rồi giảm lại từ đầu', () => {
    const o = new VisualOffset();
    const out = { x: 0, y: 0 };
    o.add(10, 0, 0);
    o.add(4, 0, 50); // còn 5 + 4 = 9
    expect(o.current(50, out).x).toBeCloseTo(9, 9);
    expect(o.current(100, out).x).toBeCloseTo(4.5, 9);
  });

  it('reset() bỏ offset; thời điểm trước lúc cộng không vượt offset ban đầu', () => {
    const o = new VisualOffset();
    const out = { x: 1, y: 1 };
    expect(o.current(0, out)).toEqual({ x: 0, y: 0 });
    o.add(8, 8, 200);
    expect(o.current(150, out)).toEqual({ x: 8, y: 8 });
    o.reset();
    expect(o.current(200, out)).toEqual({ x: 0, y: 0 });
  });

  it('ghi vào object truyền vào (không cấp phát)', () => {
    const o = new VisualOffset();
    const out = { x: 0, y: 0 };
    expect(o.current(0, out)).toBe(out);
  });
});

import { PLAYER_HITBOX_H } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { countInView, fpsWindows, summarizeFps } from './fps-stats';

const at = (frame: number, t: number): { frame: number; t: number } => ({ frame, t });

describe('fpsWindows', () => {
  it('FPS = Δframe × 1000 / Δt, không làm tròn', () => {
    const w = fpsWindows([at(0, 0), at(60, 1000), at(115, 2000), at(170, 3001)]);
    expect(w.values[0]).toBe(60);
    expect(w.values[1]).toBe(55);
    expect(w.values[2]).toBeCloseTo(54.945, 3);
    expect(w.resets).toBe(0);
    expect(w.gaps).toBe(0);
  });

  it('frame giảm (cảnh dựng lại) → bỏ cửa sổ; quãng đọc trễ → đếm gaps', () => {
    const w = fpsWindows([at(100, 0), at(10, 1000), at(70, 2000), at(170, 4000)]);
    expect(w.values).toEqual([60, 50]);
    expect(w.resets).toBe(1);
    expect(w.gaps).toBe(1);
  });
});

describe('summarizeFps', () => {
  it('mọi cửa sổ phải ≥ ngưỡng; 54,95 trượt ngưỡng 55', () => {
    expect(summarizeFps([at(0, 0), at(60, 1000), at(120, 2000)], 55).pass).toBe(true);
    const fail = summarizeFps([at(0, 0), at(60, 1000), at(115, 2001)], 55);
    expect(fail.pass).toBe(false);
    expect(fail.below).toBe(1);
    expect(fail.min).toBeLessThan(55);
  });

  it('không có cửa sổ nào → không đạt', () => {
    expect(summarizeFps([at(0, 0)], 30).pass).toBe(false);
  });
});

describe('countInView', () => {
  const camera = { scrollX: 100, scrollY: 200, viewW: 640, viewH: 360 };

  it('đếm hitbox giao khung camera', () => {
    const inside: [number, number][] = [
      [400, 512],
      [95, 512], // mép phải hitbox (105) còn trong khung
      [745, 300],
      [400, 201], // chân vừa dưới mép trên
      [400, 560 + PLAYER_HITBOX_H - 1], // đầu vừa trên mép dưới
    ];
    const outside: [number, number][] = [
      [85, 512],
      [755, 512],
      [400, 200],
      [400, 560 + PLAYER_HITBOX_H],
    ];
    expect(countInView(inside, camera)).toBe(inside.length);
    expect(countInView(outside, camera)).toBe(0);
  });
});

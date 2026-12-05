// Parallax 2 lớp (ASSETS.md mục 4.9, A-220): hệ số, lớp xa phủ kín và không lặp dọc, lớp gần neo đáy, dải trời 4K.
import { describe, expect, it } from 'vitest';
import type { ViewportSize } from '../game-types';
import { followCamera, type CameraFrame } from './camera-system';
import {
  PARALLAX_FAR_FACTOR,
  PARALLAX_FAR_HEIGHT,
  PARALLAX_NEAR_FACTOR,
  PARALLAX_NEAR_HEIGHT,
  parallaxLayout,
} from './parallax-system';

const MEADOW = { w: 4480, h: 768 };
const DAWN = { w: 3840, h: 640 };

const vp = (cssWidth: number, cssHeight: number, dpr = 1): ViewportSize => ({
  cssWidth,
  cssHeight,
  dpr,
  landscape: true,
});

const frame = (scrollX: number, scrollY: number, viewW: number, viewH: number): CameraFrame => ({
  scrollX,
  scrollY,
  viewW,
  viewH,
  zoom: 1,
});

describe('parallaxLayout', () => {
  it('hệ số 0.15 / 0.45 theo ASSETS.md mục 4.9, cao 640 / 320', () => {
    expect([PARALLAX_FAR_FACTOR, PARALLAX_NEAR_FACTOR]).toEqual([0.15, 0.45]);
    expect([PARALLAX_FAR_HEIGHT, PARALLAX_NEAR_HEIGHT]).toEqual([640, 320]);
    const l = parallaxLayout(frame(1000, 128, 740, 360), MEADOW.h);
    expect(l.far.tileX).toBe(150);
    expect(l.near.tileX).toBe(450);
    expect(parallaxLayout(frame(333, 0, 740, 360), MEADOW.h).far.tileX).toBe(Math.round(333 * 0.15));
  });

  it('chạm đáy map: lớp xa neo đáy ảnh, lớp gần neo đáy khung nhìn', () => {
    const viewH = 360;
    const l = parallaxLayout(frame(0, MEADOW.h - viewH, 740, viewH), MEADOW.h);
    expect(l.far.tileY).toBe(PARALLAX_FAR_HEIGHT - viewH);
    expect(l.near.y).toBe(viewH - PARALLAX_NEAR_HEIGHT);
    expect(l.near.y + l.near.h).toBe(viewH);
    expect(l.skyFillH).toBe(0);
  });

  it('mọi scrollY: lớp xa phủ kín khung nhìn, không lặp dọc; lớp gần không hở đáy và trôi xuống khi camera lên', () => {
    for (const viewH of [360, 533.3, 640]) {
      let prevNearY = Number.NEGATIVE_INFINITY;
      for (let scrollY = MEADOW.h - viewH; scrollY >= 0; scrollY -= 7) {
        const l = parallaxLayout(frame(500, scrollY, 1000, viewH), MEADOW.h);
        expect(l.far.w).toBe(1000);
        expect(l.skyFillH + l.far.h).toBeCloseTo(viewH, 9);
        expect(l.far.tileY).toBeGreaterThanOrEqual(0);
        expect(l.far.tileY + l.far.h).toBeLessThanOrEqual(PARALLAX_FAR_HEIGHT + 1e-9);
        expect(l.near.w).toBe(1000);
        expect(l.near.y + l.near.h).toBeGreaterThanOrEqual(viewH - 1e-9);
        expect(l.near.y).toBeGreaterThanOrEqual(prevNearY);
        prevNearY = l.near.y;
      }
    }
  });

  it('màn 3840×2160 DPR 1 trên map cao 768: zoom chạm trần 3 → dải trời phía trên, không hở mép', () => {
    const cam = followCamera(null, { x: 2000, y: 700 }, vp(3840, 2160), MEADOW.w, MEADOW.h);
    expect(cam.zoom).toBe(3);
    expect(cam.viewH).toBe(720);
    const l = parallaxLayout(cam, MEADOW.h);
    expect(l.skyFillH).toBe(720 - PARALLAX_FAR_HEIGHT);
    expect(l.skyFillH).toBeGreaterThan(0);
    expect(l.far.h).toBe(PARALLAX_FAR_HEIGHT);
    expect(l.far.tileY).toBe(0);
    expect(l.skyFillH + l.far.h).toBe(cam.viewH);
  });

  it('các viewport GĐ1 trên hai map: không có dải trời', () => {
    for (const map of [DAWN, MEADOW]) {
      for (const [w, h] of [
        [1366, 768],
        [1920, 1080],
        [740, 360],
      ] as const) {
        for (const dpr of [1, 2]) {
          const cam = followCamera(null, { x: 900, y: map.h - 128 }, vp(w, h, dpr), map.w, map.h);
          const l = parallaxLayout(cam, map.h);
          expect(l.skyFillH).toBe(0);
          expect(l.far.h).toBeCloseTo(cam.viewH, 9);
        }
      }
    }
  });
});

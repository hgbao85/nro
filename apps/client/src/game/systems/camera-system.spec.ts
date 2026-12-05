// Camera (MASTER_SPEC Phần 5.3, A-219, A-220): zoom, sàn phủ kín, kẹp trong map, deadzone, làm tròn pixel thiết bị.
import { describe, expect, it } from 'vitest';
import type { ViewportSize } from '../game-types';
import {
  CAMERA_DEADZONE_FRACTION_X,
  CAMERA_DEADZONE_FRACTION_Y,
  CAMERA_FOCUS_OFFSET_Y,
  coverZoomFactor,
  followCamera,
  totalZoom,
  zoomFactor,
  type CameraFrame,
} from './camera-system';

const DAWN = { w: 3840, h: 640 };
const MEADOW = { w: 4480, h: 768 };
const EPS = 1e-9;

const vp = (cssWidth: number, cssHeight: number, dpr = 1): ViewportSize => ({
  cssWidth,
  cssHeight,
  dpr,
  landscape: cssWidth >= cssHeight,
});

function expectInside(f: CameraFrame, map: { w: number; h: number }): void {
  expect(f.scrollX).toBeGreaterThanOrEqual(0);
  expect(f.scrollY).toBeGreaterThanOrEqual(0);
  expect(f.scrollX + f.viewW).toBeLessThanOrEqual(map.w + EPS);
  expect(f.scrollY + f.viewH).toBeLessThanOrEqual(map.h + EPS);
}

function expectDevicePixel(v: number, zoom: number): void {
  expect(Math.abs(v * zoom - Math.round(v * zoom))).toBeLessThan(1e-6);
}

describe('zoom', () => {
  it.each([
    [1366, 768, 1.2, 1138.33],
    [1920, 1080, 1.6875, 1137.78],
    [740, 360, 1, 740],
  ])('%i×%i → zoom CSS %f, khung nhìn rộng ≈ %f', (w, h, z, viewW) => {
    expect(zoomFactor(h)).toBeCloseTo(z, 9);
    for (const dpr of [1, 2]) {
      for (const map of [DAWN, MEADOW]) {
        expect(coverZoomFactor(vp(w, h, dpr), map.w, map.h)).toBeCloseTo(z, 9);
        expect(totalZoom(vp(w, h, dpr), map.w, map.h)).toBeCloseTo(z * dpr, 9);
      }
      const f = followCamera(null, { x: 1900, y: 512 }, vp(w, h, dpr), DAWN.w, DAWN.h);
      expect(f.zoom).toBeCloseTo(z * dpr, 9);
      expect(f.viewW).toBeCloseTo(viewW, 1);
      expect(f.viewH).toBeCloseTo(Math.min(640, h), 9);
    }
  });

  it('kẹp [1, 3] theo chiều cao CSS', () => {
    expect(zoomFactor(320)).toBe(1);
    expect(zoomFactor(2160)).toBe(3);
  });

  it('sàn phủ kín: màn siêu rộng 7680×1080 và map nhỏ hơn khung nhìn', () => {
    expect(coverZoomFactor(vp(7680, 1080), DAWN.w, DAWN.h)).toBe(2);
    const wide = followCamera(null, { x: 100, y: 512 }, vp(7680, 1080), DAWN.w, DAWN.h);
    expect(wide.viewW).toBeCloseTo(DAWN.w, 9);
    expectInside(wide, DAWN);
    const tiny = { w: 640, h: 320 };
    expect(coverZoomFactor(vp(1366, 768), tiny.w, tiny.h)).toBeCloseTo(2.4, 9);
    const f = followCamera(null, { x: 320, y: 300 }, vp(1366, 768, 2), tiny.w, tiny.h);
    expect(f.viewH).toBeCloseTo(tiny.h, 9);
    expectInside(f, tiny);
  });
});

describe('followCamera', () => {
  const corners = [
    { x: 0, y: 0 },
    { x: DAWN.w, y: 0 },
    { x: 0, y: DAWN.h },
    { x: DAWN.w, y: DAWN.h },
  ];

  it.each([
    [1366, 768],
    [1920, 1080],
    [740, 360],
    [7680, 1080],
    [3840, 2160],
  ])('%i×%i: khung nhìn nằm trong map ở cả bốn góc (DPR 1 và 2)', (w, h) => {
    for (const dpr of [1, 2]) {
      for (const focus of corners) {
        const f = followCamera(null, focus, vp(w, h, dpr), DAWN.w, DAWN.h);
        expectInside(f, DAWN);
        expectDevicePixel(f.scrollX, f.zoom);
        expectDevicePixel(f.scrollY, f.zoom);
      }
    }
  });

  it('prev = null: đặt tâm vào nhân vật (giữa thân)', () => {
    const f = followCamera(null, { x: 1900, y: 400 }, vp(740, 360), DAWN.w, DAWN.h);
    expect(f.scrollX + f.viewW / 2).toBeCloseTo(1900, 0);
    expect(f.scrollY + f.viewH / 2).toBeCloseTo(400 - CAMERA_FOCUS_OFFSET_Y, 0);
    const ground = followCamera(null, { x: 1900, y: 512 }, vp(740, 360), DAWN.w, DAWN.h);
    expect(ground.scrollY + ground.viewH).toBe(DAWN.h); // gần đáy map: kẹp, không lộ ngoài map
  });

  it('deadzone 10 % × 20 % ở giữa: lệch trong deadzone không cuộn, ra ngoài thì bám mép deadzone', () => {
    const v = vp(740, 360);
    const start = followCamera(null, { x: 1900, y: 400 }, v, DAWN.w, DAWN.h);
    const halfX = (start.viewW * CAMERA_DEADZONE_FRACTION_X) / 2;
    const halfY = (start.viewH * CAMERA_DEADZONE_FRACTION_Y) / 2;
    expect(halfX).toBeCloseTo(37, 9);
    expect(halfY).toBeCloseTo(36, 9);
    const inside = followCamera(start, { x: 1900 + halfX - 1, y: 400 - halfY + 1 }, v, DAWN.w, DAWN.h);
    expect(inside.scrollX).toBe(start.scrollX);
    expect(inside.scrollY).toBe(start.scrollY);
    const right = followCamera(start, { x: 1900 + halfX + 20, y: 400 }, v, DAWN.w, DAWN.h);
    expect(right.scrollX - start.scrollX).toBeCloseTo(20, 0);
    expect(right.scrollY).toBe(start.scrollY);
    const up = followCamera(start, { x: 1900, y: 400 - halfY - 30 }, v, DAWN.w, DAWN.h);
    expect(start.scrollY - up.scrollY).toBeCloseTo(30, 0);
  });

  it('đổi kích thước 1366×768 → 740×360 ở mép phải: vẫn trong map', () => {
    let f = followCamera(null, { x: DAWN.w - 5, y: 512 }, vp(1366, 768), DAWN.w, DAWN.h);
    for (let x = DAWN.w - 5; x > DAWN.w - 200; x -= 11)
      f = followCamera(f, { x, y: 512 }, vp(1366, 768), DAWN.w, DAWN.h);
    expectInside(f, DAWN);
    const resized = followCamera(f, { x: DAWN.w - 200, y: 512 }, vp(740, 360), DAWN.w, DAWN.h);
    expect(resized.viewW).toBe(740);
    expectInside(resized, DAWN);
    const back = followCamera(resized, { x: 30, y: 512 }, vp(1366, 768, 2), DAWN.w, DAWN.h);
    expectInside(back, DAWN);
    expect(back.scrollX).toBe(0);
  });

  it('làm tròn scroll theo pixel thiết bị khi không chạm mép', () => {
    for (const dpr of [1, 1.5, 2]) {
      const f = followCamera(null, { x: 1234.567, y: 333.333 }, vp(1366, 768, dpr), MEADOW.w, MEADOW.h);
      expectDevicePixel(f.scrollX, f.zoom);
      expectDevicePixel(f.scrollY, f.zoom);
      expectInside(f, MEADOW);
    }
  });
});

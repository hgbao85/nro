// Camera Phaser origin 0.5 hiện đúng khung nhìn của camera thuần origin (0, 0) (A-220, NT1-18).
import { describe, expect, it } from 'vitest';
import type { CameraFrame } from '../systems/camera-system';
import { fixedOriginFor, phaserScrollFor, projectToCanvas } from './camera-adapter';

const frames: readonly [string, CameraFrame, number, number][] = [
  ['1366×768 dpr 1', { scrollX: 0, scrollY: 0, viewW: 1138.33, viewH: 640, zoom: 1.2 }, 1366, 768],
  ['1920×1080 dpr 2', { scrollX: 2701.6, scrollY: 0, viewW: 1137.78, viewH: 640, zoom: 3.375 }, 3840, 2160],
  ['740×360 dpr 1', { scrollX: 3100, scrollY: 280, viewW: 740, viewH: 360, zoom: 1 }, 740, 360],
];

describe('camera-adapter', () => {
  it.each(frames)('%s: góc trên trái khung nhìn hiện ở pixel (0, 0), góc dưới phải ở cạnh canvas', (_n, f, w, h) => {
    const scroll = phaserScrollFor(f, w, h);
    const tl = projectToCanvas({ x: f.scrollX, y: f.scrollY }, scroll, f.zoom, w, h);
    expect(tl.x).toBeCloseTo(0, 6);
    expect(tl.y).toBeCloseTo(0, 6);
    const br = projectToCanvas({ x: f.scrollX + w / f.zoom, y: f.scrollY + h / f.zoom }, scroll, f.zoom, w, h);
    expect(br.x).toBeCloseTo(w, 6);
    expect(br.y).toBeCloseTo(h, 6);
  });

  it.each(frames)('%s: object cố định theo màn hình đặt tại gốc hiện ở pixel (0, 0)', (_n, f, w, h) => {
    const o = fixedOriginFor(w, h, f.zoom);
    // scrollFactor 0 ⇔ chiếu với scroll = 0
    const p = projectToCanvas(o, { x: 0, y: 0 }, f.zoom, w, h);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.y).toBeCloseTo(0, 6);
    const q = projectToCanvas({ x: o.x + 100, y: o.y + 50 }, { x: 0, y: 0 }, f.zoom, w, h);
    expect(q.x).toBeCloseTo(100 * f.zoom, 6);
    expect(q.y).toBeCloseTo(50 * f.zoom, 6);
  });
});

// Decor và hiệu ứng cổng (ASSETS.md mục 4.10, 4.6): kích thước, viền #1c1826, ≤ 12 màu, đứng trên gốc (0.5, 1).
import { DECOR_KINDS, type DecorKind } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { OUTLINE_COLOR } from '../key-colors';
import { renderDecor } from '../map-texture-generators';
import { alphaAt, colorSet, cropImage, pixelHash, samePixels, type PixelImage } from '../pixel-image';
import { hexToRgba } from '../color';
import { PORTAL_FRAME_COUNT, renderPortalSheet } from './fx-portal';

const SIZE: Readonly<Record<DecorKind, readonly [number, number]>> = {
  tree: [48, 64],
  house: [96, 80],
  sign: [16, 24],
  rock: [24, 16],
};

function alphaValues(img: PixelImage): Set<number> {
  const set = new Set<number>();
  for (let i = 3; i < img.data.length; i += 4) set.add(img.data[i] ?? -1);
  return set;
}

describe.each(DECOR_KINDS)('decor_%s', (kind) => {
  const img = renderDecor(kind);

  it('đúng kích thước, ≤ 12 màu, có viền #1c1826, không dùng #000000, alpha 0/255', () => {
    expect([img.width, img.height]).toEqual(SIZE[kind]);
    const colors = colorSet(img);
    expect(colors.size).toBeLessThanOrEqual(12);
    expect(colors.has(OUTLINE_COLOR)).toBe(true);
    expect(colors.has(hexToRgba('#000000'))).toBe(false);
    expect([...alphaValues(img)].sort((a, b) => a - b)).toEqual([0, 255]);
  });

  it('chạm hàng đáy ở giữa ảnh (gốc 0.5, 1) và tất định', () => {
    const mid = Math.floor(img.width / 2);
    let touches = false;
    for (let x = mid - 3; x <= mid + 3; x++) touches ||= alphaAt(img, x, img.height - 1) > 0;
    expect(touches).toBe(true);
    expect(samePixels(renderDecor(kind), img)).toBe(true);
  });
});

describe('fx_portal', () => {
  const tex = renderPortalSheet();

  it('6 frame 32×48 một hàng cách 2 px, animation fx_portal_spin 10 FPS lặp', () => {
    expect([tex.image.width, tex.image.height]).toEqual([6 * 32 + 5 * 2, 48]);
    expect(tex.frames).toHaveLength(PORTAL_FRAME_COUNT);
    tex.frames.forEach((f, i) => {
      expect(f).toEqual({ name: `spin_${i}`, x: i * 34, y: 0, width: 32, height: 48 });
    });
    expect(tex.anims).toEqual([
      { key: 'fx_portal_spin', frames: tex.frames.map((f) => f.name), frameRate: 10, repeat: -1 },
    ]);
  });

  it('frame khác nhau (xoáy quay), có pixel bán trong suốt, khe giữa frame trong suốt', () => {
    const frames = tex.frames.map((f) => pixelHash(cropImage(tex.image, f.x, f.y, f.width, f.height)));
    expect(new Set(frames).size).toBe(PORTAL_FRAME_COUNT);
    expect([...alphaValues(tex.image)].some((a) => a > 0 && a < 255)).toBe(true);
    for (let i = 0; i < PORTAL_FRAME_COUNT - 1; i++) {
      for (let y = 0; y < 48; y++) {
        expect(alphaAt(tex.image, i * 34 + 32, y)).toBe(0);
        expect(alphaAt(tex.image, i * 34 + 33, y)).toBe(0);
      }
    }
  });
});

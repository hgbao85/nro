// Nền parallax (ASSETS.md mục 4.9, 4.6): kích thước, số màu, lớp xa phủ kín, lớp gần neo đáy, lặp ngang liền mạch.
import { describe, expect, it } from 'vitest';
import { MAP_THEMES } from '../../texture-keys';
import { renderParallax } from '../map-texture-generators';
import { alphaAt, colorSet, samePixels, type PixelImage } from '../pixel-image';

/** Số hàng khác nhau giữa hai cột. */
function columnDiff(img: PixelImage, a: number, b: number): number {
  const px = new Uint32Array(img.data.buffer, img.data.byteOffset, img.width * img.height);
  let n = 0;
  for (let y = 0; y < img.height; y++) if (px[y * img.width + a] !== px[y * img.width + b]) n++;
  return n;
}

/** Mép phải nối mép trái không "gắt" hơn chỗ nối hai cột liền kề bất kỳ bên trong ảnh. */
function expectSeamless(img: PixelImage): void {
  let worstInside = 0;
  for (let x = 0; x < img.width - 1; x++) worstInside = Math.max(worstInside, columnDiff(img, x, x + 1));
  expect(columnDiff(img, img.width - 1, 0)).toBeLessThanOrEqual(worstInside);
}

function alphaValues(img: PixelImage): Set<number> {
  const set = new Set<number>();
  for (let i = 3; i < img.data.length; i += 4) set.add(img.data[i] ?? -1);
  return set;
}

describe.each(MAP_THEMES)('bg_%s_far', (theme) => {
  const img = renderParallax(theme, 'far');

  it('384×320 pixel art, phủ kín (không trong suốt), ≤ 8 màu', () => {
    expect([img.width, img.height]).toEqual([384, 320]);
    expect([...alphaValues(img)]).toEqual([255]);
    expect(colorSet(img).size).toBeLessThanOrEqual(8);
  });

  it('lặp ngang liền mạch và tất định', () => {
    expectSeamless(img);
    expect(samePixels(renderParallax(theme, 'far'), img)).toBe(true);
  });
});

describe.each(MAP_THEMES)('bg_%s_near', (theme) => {
  const img = renderParallax(theme, 'near');

  it('384×160 pixel art, neo đáy (hàng cuối đặc, hàng đầu trong suốt), ≤ 12 màu, alpha 0/255', () => {
    expect([img.width, img.height]).toEqual([384, 160]);
    for (let x = 0; x < img.width; x++) {
      expect(alphaAt(img, x, img.height - 1)).toBe(255);
      expect(alphaAt(img, x, 0)).toBe(0);
    }
    expect(colorSet(img).size).toBeLessThanOrEqual(12);
    expect([...alphaValues(img)].sort((a, b) => a - b)).toEqual([0, 255]);
  });

  it('lặp ngang liền mạch và tất định', () => {
    expectSeamless(img);
    expect(samePixels(renderParallax(theme, 'near'), img)).toBe(true);
  });
});

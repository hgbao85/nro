// Viền ngoài (ASSETS.md mục 4.6) và viền chọn lọc của nhân vật (D-48).
import { describe, expect, it } from 'vitest';
import { hexToRgba } from './color';
import { addOutline, addSelectiveOutline } from './outline';
import { createImage, getPixel, setPixel } from './pixel-image';

const LIGHT = hexToRgba('#f0e0d0');
const DARK = hexToRgba('#202030');
const EDGE_LIGHT = hexToRgba('#604040');
const EDGE_DARK = hexToRgba('#101018');

describe('viền', () => {
  it('addOutline tô một màu quanh pixel đặc (4 hướng), không tô góc chéo', () => {
    const img = createImage(5, 5);
    setPixel(img, 2, 2, LIGHT);
    addOutline(img, EDGE_LIGHT);
    for (const [x, y] of [
      [1, 2],
      [3, 2],
      [2, 1],
      [2, 3],
    ] as const)
      expect(getPixel(img, x, y)).toBe(EDGE_LIGHT);
    expect(getPixel(img, 1, 1)).toBe(0);
  });

  it('addSelectiveOutline lấy màu theo pixel kề, chọn màu tối nhất khi kề hai vật liệu, giữ trong vùng frame', () => {
    const img = createImage(8, 3);
    setPixel(img, 2, 1, LIGHT);
    setPixel(img, 4, 1, DARK);
    const pick = (c: number): number => (c === LIGHT ? EDGE_LIGHT : EDGE_DARK);
    addSelectiveOutline(img, { x: 0, y: 0, width: 6, height: 3 }, pick);
    expect(getPixel(img, 1, 1)).toBe(EDGE_LIGHT); // chỉ kề vùng sáng
    expect(getPixel(img, 2, 0)).toBe(EDGE_LIGHT);
    expect(getPixel(img, 3, 1)).toBe(EDGE_DARK); // kề cả hai: lấy màu tối hơn
    expect(getPixel(img, 5, 1)).toBe(EDGE_DARK);
    expect(getPixel(img, 6, 1)).toBe(0); // ngoài vùng frame
  });
});

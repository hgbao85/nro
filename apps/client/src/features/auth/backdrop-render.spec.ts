// A-188: phần thuần của hình nền ngoài game — sinh đúng hai lớp parallax của dawn_village và kiểm tin nhắn worker.
import { describe, expect, it } from 'vitest';
import { renderParallax } from '../../game/assets/procedural';
import { BACKDROP_THEME, isBackdropLayers, renderBackdropLayers, transferableBuffers } from './backdrop-render';

describe('renderBackdropLayers', () => {
  it('trả đúng hai lớp far/near của bộ sinh parallax theo bgTheme của dawn_village', () => {
    const layers = renderBackdropLayers();
    const far = renderParallax(BACKDROP_THEME, 'far');
    const near = renderParallax(BACKDROP_THEME, 'near');
    expect([layers.far.width, layers.far.height]).toEqual([far.width, far.height]);
    expect([layers.near.width, layers.near.height]).toEqual([near.width, near.height]);
    expect(layers.far.data).toEqual(far.data); // bộ sinh deterministic: cùng điểm ảnh
    expect(isBackdropLayers(layers)).toBe(true);
  });

  it('chuyển được cả hai buffer (không sao chép khi gửi từ worker)', () => {
    const layers = renderBackdropLayers();
    expect(transferableBuffers(layers)).toEqual([layers.far.data.buffer, layers.near.data.buffer]);
  });
});

describe('isBackdropLayers', () => {
  const image = (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

  it('nhận hai ảnh RGBA hợp lệ', () => {
    expect(isBackdropLayers({ far: image(4, 2), near: image(4, 1) })).toBe(true);
  });

  it.each([
    ['null', null],
    ['chuỗi', 'far'],
    ['thiếu near', { far: image(4, 2) }],
    [
      'data không phải Uint8ClampedArray',
      { far: image(4, 2), near: { width: 4, height: 1, data: new Uint8Array(16) } },
    ],
    ['sai độ dài data', { far: image(4, 2), near: { width: 4, height: 2, data: new Uint8ClampedArray(16) } }],
    ['kích thước 0', { far: image(4, 2), near: { width: 0, height: 0, data: new Uint8ClampedArray(0) } }],
    ['kích thước lẻ', { far: image(4, 2), near: { width: 1.5, height: 2, data: new Uint8ClampedArray(12) } }],
  ])('từ chối tin nhắn sai dạng: %s', (_label, value) => {
    expect(isBackdropLayers(value)).toBe(false);
  });
});

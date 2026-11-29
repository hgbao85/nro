// Sắc độ theo ASSETS.md mục 4.6: sáng = L + 12, H lệch 5° về vàng; tối = L − 15, H lệch 10° về tím-lam, S + 5.
import { describe, expect, it } from 'vitest';
import { hexToRgb, hexToRgba, hueToward, rgbaToHex, rgbToHsl, shadesOf, unpackRgba } from './color';

const hslOf = (c: number) => rgbToHsl(unpackRgba(c));

describe('color', () => {
  it('đọc/ghi #rrggbb', () => {
    expect(hexToRgb('#3f6db0')).toEqual({ r: 0x3f, g: 0x6d, b: 0xb0 });
    expect(rgbaToHex(hexToRgba('#3f6db0'))).toBe('#3f6db0');
    expect(hexToRgba('#ff00ff', 128) & 0xff).toBe(128);
    expect(() => hexToRgb('#xyz')).toThrow(RangeError);
  });

  it('hueToward đi theo cung ngắn nhất, không vượt đích', () => {
    expect(hueToward(0, 60, 5)).toBe(5);
    expect(hueToward(100, 60, 5)).toBe(95);
    expect(hueToward(58, 60, 5)).toBe(60);
    expect(hueToward(350, 250, 10)).toBe(340);
    expect(hueToward(200, 250, 10)).toBe(210);
    expect(hueToward(355, 60, 10)).toBe(5);
  });

  it.each(['#3f6db0', '#d9a57a', '#5e9b4c', '#8a1c22', '#a59ac9'])('shadesOf(%s) theo quy tắc HSL', (hex) => {
    const s = shadesOf(hex);
    const base = hslOf(s.base);
    const light = hslOf(s.light);
    const dark = hslOf(s.dark);
    expect(rgbaToHex(s.base)).toBe(hex);
    expect(light.l).toBeCloseTo(Math.min(100, base.l + 12), 0);
    expect(dark.l).toBeCloseTo(Math.max(0, base.l - 15), 0);
    expect(Math.abs(hueToward(base.h, 60, 5) - light.h)).toBeLessThan(2.5);
    expect(Math.abs(hueToward(base.h, 250, 10) - dark.h)).toBeLessThan(2.5);
  });

  it('màu xám giữ xám ở sắc độ tối (không nhuốm hue 0)', () => {
    const { r, g, b } = unpackRgba(shadesOf('#808080').dark);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });
});

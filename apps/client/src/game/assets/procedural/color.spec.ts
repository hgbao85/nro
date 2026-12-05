// Sắc độ theo ASSETS.md mục 4.6: sáng = L + 12, H lệch 5° về vàng; tối = L − 15, H lệch 10° về tím-lam, S + 5.
import { describe, expect, it } from 'vitest';
import {
  characterShades,
  hexToRgb,
  hexToRgba,
  hueToward,
  outlineShade,
  rgbaToHex,
  rgbToHsl,
  shadesOf,
  unpackRgba,
} from './color';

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

  it.each(['#e9c9b8', '#c0263a', '#eeeff5', '#f1ecdf', '#3b3746', '#23263a', '#7b746e'])(
    'outlineShade(%s): tối hơn vật liệu, không đen tuyền, cạnh vùng sáng không quá tối (D-48)',
    (hex) => {
      const out = hslOf(outlineShade(hex));
      const s = shadesOf(hex);
      const base = hslOf(s.base);
      expect(out.l).toBeLessThan(base.l); // luôn tối hơn sắc độ gốc
      if (base.l >= 30) expect(out.l).toBeLessThanOrEqual(hslOf(s.dark).l + 0.5); // và không sáng hơn sắc độ tối
      expect(out.l).toBeGreaterThanOrEqual(Math.min(7, base.l) - 0.5);
      expect(outlineShade(hex) >>> 8).not.toBe(0);
      if (base.l >= 70) expect(out.l).toBeGreaterThanOrEqual(25);
    },
  );

  it('outlineShade của màu gần xám (trắng, ngà) là xám tím lạnh, không ngả nâu', () => {
    for (const hex of ['#eeeff5', '#f1ecdf', '#c8cbd8']) {
      const { h } = hslOf(outlineShade(hex));
      expect(Math.abs(h - 250)).toBeLessThan(3);
    }
  });

  it.each(['#23263a', '#2a2433', '#2c2833', '#3b3746', '#565b66', '#6e4a2c', '#e9c9b8', '#c0263a', '#eeeff5'])(
    'characterShades(%s): viền < tối < gốc ở cả vật liệu tối, sáng giữ nguyên (D-48)',
    (hex) => {
      const s = characterShades(hex);
      const out = hslOf(outlineShade(hex)).l;
      const dark = hslOf(s.dark).l;
      const base = hslOf(s.base).l;
      expect(dark).toBeGreaterThan(out + 2); // bóng tối không lẫn vào viền, không thành lỗ đen
      expect(dark).toBeLessThan(base);
      expect(s.light).toBe(shadesOf(hex).light);
      expect(s.base).toBe(shadesOf(hex).base);
      if (base - 15 >= out + 4) expect(s.dark).toBe(shadesOf(hex).dark); // màu đủ sáng: giữ quy tắc chung
    },
  );
});

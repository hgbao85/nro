// Màu và sắc độ theo ASSETS.md mục 4.6: races.ts/bảng theme lưu màu gốc; sắc độ sáng = L + 12 điểm, H lệch 5°
// về phía vàng; sắc độ tối = L − 15 điểm, H lệch 10° về phía tím-lam, S + 5 điểm (vật liệu nhân vật có sàn sáng hơn
// viền chọn lọc, `characterShades`, D-48). Chỉ dùng phép tính IEEE cơ bản (tất định trên mọi trình duyệt).
import type { Rgba } from './pixel-image';

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Hsl {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

/** Bộ ba sắc độ của một vật liệu. */
export interface Shades {
  readonly light: Rgba;
  readonly base: Rgba;
  readonly dark: Rgba;
}

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

export const HUE_YELLOW = 60;
export const HUE_BLUE_VIOLET = 250; // "tím-lam" của mục 4.6 quy ước là hue 250°
export const LIGHT_L_DELTA = 12;
export const LIGHT_H_SHIFT = 5;
export const DARK_L_DELTA = 15;
export const DARK_H_SHIFT = 10;
export const DARK_S_DELTA = 5;
/**
 * Viền chọn lọc của nhân vật (D-48): L = 42 % L gốc, kẹp trong 7..32; H lệch 15° về tím-lam; S + 10. Màu gần xám
 * (độ chênh max − min của R, G, B < 40, vd. trắng, ngà, bạc) lấy hẳn hue tím-lam với S = 20: viền xám tím lạnh.
 */
export const OUTLINE_L_FACTOR = 0.42;
export const OUTLINE_L_MIN = 7;
export const OUTLINE_L_MAX = 32;
export const OUTLINE_H_SHIFT = 15;
export const OUTLINE_S_DELTA = 10;
export const OUTLINE_MUTED_CHROMA = 40;
export const OUTLINE_MUTED_TINT = 20;
/**
 * Vật liệu nhân vật (D-48): sắc độ tối sáng hơn viền chọn lọc ít nhất 4 điểm L (không quá nửa khoảng viền → gốc),
 * để thứ tự viền < tối < gốc giữ đúng cả ở vật liệu tối (tóc đen, áo đen sắt) và bóng tối không thành lỗ đen.
 */
export const CHARACTER_DARK_GAP = 4;

export function packRgba(r: number, g: number, b: number, a = 255): Rgba {
  return (r * 0x1000000 + (g << 16) + (b << 8) + a) >>> 0;
}

export function unpackRgba(c: Rgba): Rgb & { a: number } {
  return { r: (c >>> 24) & 0xff, g: (c >>> 16) & 0xff, b: (c >>> 8) & 0xff, a: c & 0xff };
}

export function hexToRgb(hex: string): Rgb {
  if (!HEX_PATTERN.test(hex)) throw new RangeError(`Màu phải dạng #rrggbb: ${hex}`);
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

export function hexToRgba(hex: string, alpha = 255): Rgba {
  const { r, g, b } = hexToRgb(hex);
  return packRgba(r, g, b, alpha);
}

export function rgbaToHex(c: Rgba): string {
  const { r, g, b } = unpackRgba(c);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Phần RGB (24 bit) của màu, dùng để so khớp màu khoá không phụ thuộc alpha. */
export function rgb24(c: Rgba): number {
  return Math.floor(c / 256);
}

export function withAlpha(c: Rgba, alpha: number): Rgba {
  return (rgb24(c) * 256 + alpha) >>> 0;
}

export function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: Hsl): Rgb {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hp < 1) [r1, g1, b1] = [c, x, 0];
  else if (hp < 2) [r1, g1, b1] = [x, c, 0];
  else if (hp < 3) [r1, g1, b1] = [0, c, x];
  else if (hp < 4) [r1, g1, b1] = [0, x, c];
  else if (hp < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = ln - c / 2;
  const to255 = (v: number): number => Math.min(255, Math.max(0, Math.round((v + m) * 255)));
  return { r: to255(r1), g: to255(g1), b: to255(b1) };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Xoay hue `h` về phía `target` tối đa `amount` độ theo cung ngắn nhất. */
export function hueToward(h: number, target: number, amount: number): number {
  const delta = ((((target - h) % 360) + 540) % 360) - 180;
  const step = clamp(delta, -amount, amount);
  return (((h + step) % 360) + 360) % 360;
}

export function lightShade(hex: string): Rgba {
  const hsl = rgbToHsl(hexToRgb(hex));
  const h = hsl.s === 0 ? hsl.h : hueToward(hsl.h, HUE_YELLOW, LIGHT_H_SHIFT);
  const { r, g, b } = hslToRgb({ h, s: hsl.s, l: clamp(hsl.l + LIGHT_L_DELTA, 0, 100) });
  return packRgba(r, g, b);
}

/** Sắc độ tối; `minL` là sàn độ sáng (mặc định 0, dùng cho vật liệu nhân vật, `characterShades`). */
export function darkShade(hex: string, minL = 0): Rgba {
  const hsl = rgbToHsl(hexToRgb(hex));
  const grey = hsl.s === 0;
  const h = grey ? hsl.h : hueToward(hsl.h, HUE_BLUE_VIOLET, DARK_H_SHIFT);
  const s = grey ? 0 : clamp(hsl.s + DARK_S_DELTA, 0, 100);
  const { r, g, b } = hslToRgb({ h, s, l: clamp(Math.max(hsl.l - DARK_L_DELTA, minL), 0, 100) });
  return packRgba(r, g, b);
}

/** Bộ ba sáng/gốc/tối từ màu gốc `#rrggbb`. */
export function shadesOf(hex: string): Shades {
  return { light: lightShade(hex), base: hexToRgba(hex), dark: darkShade(hex) };
}

/** Độ sáng HSL (0..100) của viền chọn lọc cạnh vật liệu có độ sáng `l`. */
export function outlineLightness(l: number): number {
  return Math.min(clamp(l * OUTLINE_L_FACTOR, OUTLINE_L_MIN, OUTLINE_L_MAX), l);
}

/**
 * Sắc độ của vật liệu nhân vật (da, tóc, áo, viền, sừng; D-48): như `shadesOf` nhưng sắc độ tối có sàn
 * L ≥ min(L viền + CHARACTER_DARK_GAP, (L viền + L gốc) / 2), nên viền < tối < gốc ở mọi màu.
 */
export function characterShades(hex: string): Shades {
  const l = rgbToHsl(hexToRgb(hex)).l;
  const outline = outlineLightness(l);
  const floor = Math.min(outline + CHARACTER_DARK_GAP, (outline + l) / 2);
  return { light: lightShade(hex), base: hexToRgba(hex), dark: darkShade(hex, floor) };
}

/** Màu viền chọn lọc cạnh một vật liệu màu `hex`: luôn tối hơn sắc độ gốc, không đen tuyền ở vùng sáng (D-48). */
export function outlineShade(hex: string): Rgba {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb);
  const muted = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b) < OUTLINE_MUTED_CHROMA;
  const h = muted ? HUE_BLUE_VIOLET : hueToward(hsl.h, HUE_BLUE_VIOLET, OUTLINE_H_SHIFT);
  const s = muted ? OUTLINE_MUTED_TINT : clamp(hsl.s + OUTLINE_S_DELTA, 0, 100);
  const { r, g, b } = hslToRgb({ h, s, l: outlineLightness(hsl.l) });
  return packRgba(r, g, b);
}

/** Độ sáng tương đối xấp xỉ (0..255) để so màu nào tối hơn. */
export function lumaOf(c: Rgba): number {
  const { r, g, b } = unpackRgba(c);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

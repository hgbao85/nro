// Màu khoá của lớp nhân vật (ASSETS.md mục 4.4): lớp vẽ bằng các màu này, lúc ghép được thay đúng từng màu
// (so khớp RGB chính xác, giữ alpha) bằng bảng màu của tộc. Màu khoá không dùng cho chi tiết nào khác.
import { hexToRgba, type Shades } from './color';
import type { Rgba } from './pixel-image';

export const KEY_REGIONS = ['skin', 'hair', 'outfit', 'trim'] as const;
export type KeyRegion = (typeof KEY_REGIONS)[number];

const KEY_SKIN: Shades = { light: hexToRgba('#ff66ff'), base: hexToRgba('#ff00ff'), dark: hexToRgba('#b300b3') };
const KEY_HAIR: Shades = { light: hexToRgba('#66ff66'), base: hexToRgba('#00ff00'), dark: hexToRgba('#00b300') };
const KEY_OUTFIT: Shades = { light: hexToRgba('#66ffff'), base: hexToRgba('#00ffff'), dark: hexToRgba('#00b3b3') };
const KEY_TRIM: Shades = { light: hexToRgba('#ffff66'), base: hexToRgba('#ffff00'), dark: hexToRgba('#b3b300') };

export const KEY_COLORS: Readonly<Record<KeyRegion, Shades>> = {
  skin: KEY_SKIN,
  hair: KEY_HAIR,
  outfit: KEY_OUTFIT,
  trim: KEY_TRIM,
};

/** Viền ngoài 1 pixel art của nhân vật và decor (mục 4.6, không dùng #000000). */
export const OUTLINE_COLOR: Rgba = hexToRgba('#1c1826');

export const SHADE_NAMES = ['light', 'base', 'dark'] as const;

/** 12 màu khoá (RGBA, alpha 255). */
export const ALL_KEY_COLORS: readonly Rgba[] = KEY_REGIONS.flatMap((region) =>
  SHADE_NAMES.map((shade) => KEY_COLORS[region][shade]),
);

const KEY_RGB = new Set(ALL_KEY_COLORS.map((c) => Math.floor(c / 256)));

/** Màu (bỏ qua alpha) có phải màu khoá không. */
export function isKeyColor(c: Rgba): boolean {
  return KEY_RGB.has(Math.floor(c / 256));
}

// Bảng màu nền parallax (ASSETS.md mục 4.9; giới hạn mục 4.6: lớp xa ≤ 8 màu, lớp gần ≤ 12 màu).
// Lớp xa nhạt nhất, lớp gần đậm hơn, nhân vật nổi bật trên cả hai.
import { hexToRgba, shadesOf, type Shades } from '../color';
import type { Rgba } from '../pixel-image';

export const VILLAGE_SKY_BLUE: Rgba = hexToRgba('#9ec3e6');
export const VILLAGE_SKY_PINK: Rgba = hexToRgba('#e9a0b4');
export const VILLAGE_SKY_PEACH: Rgba = hexToRgba('#f6b38a');
export const VILLAGE_SUN: Rgba = hexToRgba('#fde2c0');
export const VILLAGE_MOUNTAIN: Shades = shadesOf('#a59ac9');

export const VILLAGE_HILL: Shades = shadesOf('#6f9a5a');
export const VILLAGE_TREE: Rgba = hexToRgba('#4f7c47');
export const VILLAGE_TRUNK: Rgba = hexToRgba('#6a5040');
export const VILLAGE_WALL: Rgba = hexToRgba('#d8c8a8');
export const VILLAGE_ROOF: Rgba = hexToRgba('#a85a48');
export const VILLAGE_ROOF_DARK: Rgba = hexToRgba('#7d3f35');
export const VILLAGE_SMOKE: Rgba = hexToRgba('#e8e3ea');

export const MEADOW_SKY_TOP: Rgba = hexToRgba('#8fd0f0');
export const MEADOW_SKY_MID: Rgba = hexToRgba('#aedef4');
export const MEADOW_SKY_HORIZON: Rgba = hexToRgba('#cdebf7');
export const MEADOW_CLOUD: Rgba = hexToRgba('#f7fbfd');
export const MEADOW_CLOUD_SHADOW: Rgba = hexToRgba('#e2f0f7');
export const MEADOW_FAR_HILL: Rgba = hexToRgba('#a9cbe0');
export const MEADOW_FAR_HILL_LIGHT: Rgba = hexToRgba('#bcd8ea');

export const MEADOW_HILL: Shades = shadesOf('#7bbf4e');
export const MEADOW_BACK_HILL: Rgba = hexToRgba('#93c96b');
export const MEADOW_FLOWER: Rgba = hexToRgba('#f3e6a0');

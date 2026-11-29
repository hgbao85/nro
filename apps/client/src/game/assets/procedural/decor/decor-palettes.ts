// Bảng màu decor và hiệu ứng (ASSETS.md mục 4.10; mỗi decor ≤ 12 màu kể cả viền #1c1826).
import { hexToRgba, shadesOf, type Shades } from '../color';
import type { Rgba } from '../pixel-image';

export const TREE_LEAVES: Shades = shadesOf('#4f8a3c');
export const TREE_BARK: Shades = shadesOf('#6e4a30');

export const HOUSE_WOOD: Shades = shadesOf('#9b6a3f');
export const HOUSE_ROOF_TILE: Shades = shadesOf('#9a4a3a'); // ngói đất nung
export const HOUSE_STONE: Shades = shadesOf('#a39a8c');
export const HOUSE_WINDOW_GLOW: Rgba = hexToRgba('#f2c661'); // ánh vàng ấm
export const HOUSE_WINDOW_SHINE: Rgba = hexToRgba('#fbe39a');

export const SIGN_WOOD: Shades = shadesOf('#9b6a3f');
export const SIGN_STONE: Shades = shadesOf('#a39a8c');

export const ROCK_SLATE: Shades = shadesOf('#8c7b6a'); // đá phiến xám ấm

// fx_portal: xoáy ngọc lam và trắng, bán trong suốt (chỉ lớp fx_* được dùng alpha trung gian), blend ADD khi vẽ.
export const PORTAL_CORE: Rgba = hexToRgba('#ffffff', 230);
export const PORTAL_ARM: Rgba = hexToRgba('#ffffff', 200);
export const PORTAL_GLOW: Rgba = hexToRgba('#7fe8dc', 170);
export const PORTAL_BODY: Rgba = hexToRgba('#46c1b5', 110);
export const PORTAL_RIM: Rgba = hexToRgba('#2b8f86', 200);
export const PORTAL_SPARK: Rgba = hexToRgba('#ffffff', 255);

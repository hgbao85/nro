// Bảng màu tileset theo theme (ASSETS.md mục 4.8). Mỗi vật liệu 3 sắc độ tính từ màu gốc (mục 4.6);
// mỗi tileset ≤ 16 màu.
import { hexToRgba, shadesOf, type Shades } from '../color';
import type { Rgba } from '../pixel-image';
import type { MapTheme } from '../../texture-keys';

export type PathStyle = 'paving' | 'packed';
export type PlatformStyle = 'plank' | 'slate';

export interface TileTheme {
  readonly grass: Shades;
  readonly soil: Shades;
  readonly stone: Shades; // đá lát (làng) / đá phiến (đồng cỏ)
  readonly wood: Shades;
  readonly petalA: Rgba;
  readonly petalB: Rgba;
  readonly path: PathStyle;
  readonly platform: PlatformStyle;
}

const VILLAGE_GRASS = '#5e9b4c';
const VILLAGE_SOIL = '#8a5a3b';
const VILLAGE_PAVING = '#a39a8c';
const VILLAGE_WOOD = '#9b6a3f';
const VILLAGE_PETAL_PINK = '#e9a0b4';
const VILLAGE_PETAL_CREAM = '#f4ecd2';

const MEADOW_GRASS = '#6db347';
const MEADOW_SOIL = '#7a5233';
const MEADOW_SLATE = '#8c7b6a';
const MEADOW_WOOD = '#9b6a3f';
const MEADOW_PETAL_YELLOW = '#f3e28a';
const MEADOW_PETAL_WHITE = '#f4f1e4';

export const TILE_THEMES: Readonly<Record<MapTheme, TileTheme>> = {
  village: {
    grass: shadesOf(VILLAGE_GRASS),
    soil: shadesOf(VILLAGE_SOIL),
    stone: shadesOf(VILLAGE_PAVING),
    wood: shadesOf(VILLAGE_WOOD),
    petalA: hexToRgba(VILLAGE_PETAL_PINK),
    petalB: hexToRgba(VILLAGE_PETAL_CREAM),
    path: 'paving',
    platform: 'plank',
  },
  meadow: {
    grass: shadesOf(MEADOW_GRASS),
    soil: shadesOf(MEADOW_SOIL),
    stone: shadesOf(MEADOW_SLATE),
    wood: shadesOf(MEADOW_WOOD),
    petalA: hexToRgba(MEADOW_PETAL_YELLOW),
    petalB: hexToRgba(MEADOW_PETAL_WHITE),
    path: 'packed',
    platform: 'slate',
  },
};

/** Tileset collision (chỉ dùng trong Tiled và lớp debug): đỏ bán trong suốt = rắn, vàng = platform một chiều. */
export const COLLISION_SOLID_FILL: Rgba = hexToRgba('#d93a3a', 128);
export const COLLISION_SOLID_EDGE: Rgba = hexToRgba('#d93a3a', 220);
export const COLLISION_PLATFORM_FILL: Rgba = hexToRgba('#e8c53a', 96);
export const COLLISION_PLATFORM_EDGE: Rgba = hexToRgba('#e8c53a', 255);

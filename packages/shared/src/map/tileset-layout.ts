// Quy ước tileset của map (ASSETS.md mục 4.5, 4.8; A-22): nhúng trong .tmj, tên = texture key,
// `tiles_collision` đặt đầu (firstgid 1), `tiles_{theme}` sau (firstgid 3). Chỉ thêm ô vào CUỐI bảng ThemeTile.
import { TILE_SIZE } from '../constants/game';

export const COLLISION_TILESET_NAME = 'tiles_collision';
export const COLLISION_TILESET_FIRSTGID = 1;
export const COLLISION_TILE_COUNT = 2; // ô 0 = rắn (gid 1), ô 1 = platform một chiều (gid 2)
export const COLLISION_TILESET_COLUMNS = 2;

export const THEME_TILESET_FIRSTGID = 3;
export const THEME_TILESET_COLUMNS = 8;

/** Ô đùn 1 px: margin 1, spacing 2 (ASSETS.md mục 4.8). */
export const TILESET_MARGIN = 1;
export const TILESET_SPACING = 2;

/**
 * Chỉ số ô (id cục bộ, gid = THEME_TILESET_FIRSTGID + id) của tileset chủ đề, dùng chung cho mọi theme.
 * Bộ sinh tileset procedural của client vẽ đúng thứ tự này cho `tiles_village`, `tiles_meadow`.
 */
export const ThemeTile = {
  GROUND_TOP: 0, // mặt đất có cỏ
  GROUND_FILL: 1, // đất bên trong
  GROUND_TOP_LEFT: 2, // mặt đất ở mép trái (hở bên trái)
  GROUND_TOP_RIGHT: 3,
  GROUND_SIDE_LEFT: 4, // thành đất hở bên trái
  GROUND_SIDE_RIGHT: 5,
  GROUND_DEEP: 6, // đất sâu, nhiều đá
  PATH_TOP: 7, // mặt đường lát (đá lát ở làng, đất nện ở đồng cỏ)
  PLATFORM_LEFT: 8, // platform một chiều: mặt trên dày 3 pixel art, phần dưới thưa
  PLATFORM_MID: 9,
  PLATFORM_RIGHT: 10,
  FENCE: 11, // background_decor
  BUSH: 12, // background_decor
  GRASS_TUFT: 13, // foreground_decor
  FLOWERS: 14, // foreground_decor
  PEBBLES: 15, // foreground_decor
} as const;
export type ThemeTile = (typeof ThemeTile)[keyof typeof ThemeTile];
export const THEME_TILE_COUNT = 16;

/** Bit lật/xoay Tiled nằm ở 4 bit cao của gid. */
export const TILED_GID_MASK = 0x0fffffff;

export function themeTilesetName(theme: string): string {
  return `tiles_${theme}`;
}

export function themeTileGid(tile: ThemeTile): number {
  return THEME_TILESET_FIRSTGID + tile;
}

/** Ảnh PNG để chỉnh trong Tiled, đường dẫn tương đối từ thư mục `content/maps/` (client GĐ1 không tải). */
export function tilesetImagePath(name: string): string {
  return `tilesets/${name}.png`;
}

/** Kích thước ảnh tileset có margin/spacing chuẩn. */
export function tilesetImageSize(columns: number, tileCount: number): { width: number; height: number } {
  const rows = Math.ceil(tileCount / columns);
  const span = (n: number): number => 2 * TILESET_MARGIN + n * TILE_SIZE + (n - 1) * TILESET_SPACING;
  return { width: span(columns), height: span(rows) };
}

export function parallaxFarKey(theme: string): string {
  return `bg_${theme}_far`;
}

export function parallaxNearKey(theme: string): string {
  return `bg_${theme}_near`;
}

export function musicKey(theme: string): string {
  return `bgm_${theme}`;
}

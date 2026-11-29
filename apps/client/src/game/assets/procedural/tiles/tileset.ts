// Tileset theo ASSETS.md mục 4.8 và packages/shared/src/map/tileset-layout.ts: ô vẽ 16×16 pixel art, phóng ×2
// thành 32×32, đùn viền 1 px (margin 1, spacing 2). `tiles_{theme}` 8 cột 16 ô (272×68); `tiles_collision` 2 ô (68×34).
import {
  COLLISION_TILE_COUNT,
  COLLISION_TILESET_COLUMNS,
  THEME_TILE_COUNT,
  THEME_TILESET_COLUMNS,
  ThemeTile,
  TILE_SIZE,
  TILESET_MARGIN,
  TILESET_SPACING,
  tilesetImageSize,
} from '@dw/shared';
import { ART_SCALE, type MapTheme } from '../../texture-keys';
import { copyRect, createImage, fillRect, getPixel, scaleNearest, setPixel, type PixelImage } from '../pixel-image';
import { createRng, hashSeed } from '../prng';
import {
  paintGroundDeep,
  paintGroundFill,
  paintGroundSideLeft,
  paintGroundSideRight,
  paintGroundTop,
  paintGroundTopLeft,
  paintGroundTopRight,
  paintPathTop,
  paintPlatformLeft,
  paintPlatformMid,
  paintPlatformRight,
  TILE_ART_SIZE,
  type TilePainter,
} from './tile-ground';
import {
  COLLISION_PLATFORM_EDGE,
  COLLISION_PLATFORM_FILL,
  COLLISION_SOLID_EDGE,
  COLLISION_SOLID_FILL,
  TILE_THEMES,
} from './tile-palettes';
import { paintBush, paintFence, paintFlowers, paintGrassTuft, paintPebbles } from './tile-props';

if (TILE_ART_SIZE * ART_SCALE !== TILE_SIZE) throw new Error('Ô tileset phải là 16 pixel art × ART_SCALE = TILE_SIZE');

const PAINTERS: Readonly<Record<ThemeTile, TilePainter>> = {
  [ThemeTile.GROUND_TOP]: paintGroundTop,
  [ThemeTile.GROUND_FILL]: paintGroundFill,
  [ThemeTile.GROUND_TOP_LEFT]: paintGroundTopLeft,
  [ThemeTile.GROUND_TOP_RIGHT]: paintGroundTopRight,
  [ThemeTile.GROUND_SIDE_LEFT]: paintGroundSideLeft,
  [ThemeTile.GROUND_SIDE_RIGHT]: paintGroundSideRight,
  [ThemeTile.GROUND_DEEP]: paintGroundDeep,
  [ThemeTile.PATH_TOP]: paintPathTop,
  [ThemeTile.PLATFORM_LEFT]: paintPlatformLeft,
  [ThemeTile.PLATFORM_MID]: paintPlatformMid,
  [ThemeTile.PLATFORM_RIGHT]: paintPlatformRight,
  [ThemeTile.FENCE]: paintFence,
  [ThemeTile.BUSH]: paintBush,
  [ThemeTile.GRASS_TUFT]: paintGrassTuft,
  [ThemeTile.FLOWERS]: paintFlowers,
  [ThemeTile.PEBBLES]: paintPebbles,
};

/** Toạ độ góc trên-trái của ô `index` (đã tính margin/spacing). */
export function tileOrigin(index: number, columns: number): { x: number; y: number } {
  const col = index % columns;
  const row = Math.floor(index / columns);
  return {
    x: TILESET_MARGIN + col * (TILE_SIZE + TILESET_SPACING),
    y: TILESET_MARGIN + row * (TILE_SIZE + TILESET_SPACING),
  };
}

/** Đặt ô 32×32 vào ảnh tileset và đùn 1 px ở bốn cạnh (lặp pixel mép, chống lem viền khi lọc). */
function placeTile(out: PixelImage, tile: PixelImage, index: number, columns: number): void {
  const { x, y } = tileOrigin(index, columns);
  const last = TILE_SIZE - 1;
  copyRect(out, tile, 0, 0, TILE_SIZE, TILE_SIZE, x, y);
  for (let i = 0; i < TILE_SIZE; i++) {
    setPixel(out, x + i, y - 1, getPixel(tile, i, 0));
    setPixel(out, x + i, y + TILE_SIZE, getPixel(tile, i, last));
    setPixel(out, x - 1, y + i, getPixel(tile, 0, i));
    setPixel(out, x + TILE_SIZE, y + i, getPixel(tile, last, i));
  }
  setPixel(out, x - 1, y - 1, getPixel(tile, 0, 0));
  setPixel(out, x + TILE_SIZE, y - 1, getPixel(tile, last, 0));
  setPixel(out, x - 1, y + TILE_SIZE, getPixel(tile, 0, last));
  setPixel(out, x + TILE_SIZE, y + TILE_SIZE, getPixel(tile, last, last));
}

/** Một ô ở độ phân giải pixel art 16×16 (chưa phóng). */
export function renderThemeTileArt(theme: MapTheme, tile: ThemeTile): PixelImage {
  const img = createImage(TILE_ART_SIZE, TILE_ART_SIZE);
  PAINTERS[tile](img, TILE_THEMES[theme], createRng(hashSeed(`tiles_${theme}:${tile}`)));
  return img;
}

export function renderThemeTileset(theme: MapTheme): PixelImage {
  const { width, height } = tilesetImageSize(THEME_TILESET_COLUMNS, THEME_TILE_COUNT);
  const out = createImage(width, height);
  for (let i = 0; i < THEME_TILE_COUNT; i++) {
    const art = renderThemeTileArt(theme, i as ThemeTile);
    placeTile(out, scaleNearest(art, ART_SCALE), i, THEME_TILESET_COLUMNS);
  }
  return out;
}

function collisionTileArt(index: number): PixelImage {
  const img = createImage(TILE_ART_SIZE, TILE_ART_SIZE);
  const last = TILE_ART_SIZE - 1;
  if (index === 0) {
    fillRect(img, 0, 0, TILE_ART_SIZE, TILE_ART_SIZE, COLLISION_SOLID_EDGE);
    fillRect(img, 1, 1, last - 1, last - 1, COLLISION_SOLID_FILL);
  } else {
    fillRect(img, 0, 0, TILE_ART_SIZE, 3, COLLISION_PLATFORM_EDGE); // vạch ngang phía trên
    fillRect(img, 0, 3, TILE_ART_SIZE, TILE_ART_SIZE - 3, COLLISION_PLATFORM_FILL);
  }
  return img;
}

/** `tiles_collision`: ô 0 = rắn (gid 1), ô 1 = platform một chiều (gid 2). */
export function renderCollisionTileset(): PixelImage {
  const { width, height } = tilesetImageSize(COLLISION_TILESET_COLUMNS, COLLISION_TILE_COUNT);
  const out = createImage(width, height);
  for (let i = 0; i < COLLISION_TILE_COUNT; i++) {
    placeTile(out, scaleNearest(collisionTileArt(i), ART_SCALE), i, COLLISION_TILESET_COLUMNS);
  }
  return out;
}

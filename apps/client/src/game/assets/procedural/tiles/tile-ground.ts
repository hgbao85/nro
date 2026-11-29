// Ô mặt đất, đường và platform (ThemeTile 0..10) vẽ ở 16×16 pixel art (ASSETS.md mục 4.8). Ô đất là ô đặc
// (khớp collision); platform một chiều có mặt trên dày 3 pixel art viền sáng, phần dưới thưa.
import { chance, randInt, type Rng } from '../prng';
import { fillRect, hline, setPixel, TRANSPARENT, type PixelImage } from '../pixel-image';
import type { TileTheme } from './tile-palettes';

export const TILE_ART_SIZE = 16;
const LAST = TILE_ART_SIZE - 1;

export type TilePainter = (img: PixelImage, theme: TileTheme, rng: Rng) => void;

function soilFill(img: PixelImage, t: TileTheme, rng: Rng, y0: number, darkChance: number, stones: number): void {
  for (let y = y0; y <= LAST; y++) {
    for (let x = 0; x <= LAST; x++) {
      const r = rng();
      setPixel(img, x, y, r < darkChance ? t.soil.dark : r < darkChance + 0.05 ? t.soil.light : t.soil.base);
    }
  }
  for (let i = 0; i < stones; i++) {
    const x = randInt(rng, 0, LAST - 2);
    const y = randInt(rng, Math.max(y0, 0), LAST - 1);
    hline(img, x, x + 1, y, t.stone.light);
    hline(img, x, x + 2, y + 1, t.stone.base);
    setPixel(img, x + 2, y, t.stone.base);
    setPixel(img, x + 2, y + 1, t.stone.dark);
  }
}

/** Lớp cỏ hàng 0..3 và vài sợi cỏ rủ xuống hàng 4. */
function grassTop(img: PixelImage, t: TileTheme, rng: Rng): void {
  for (let x = 0; x <= LAST; x++) {
    setPixel(img, x, 0, chance(rng, 0.8) ? t.grass.light : t.grass.base);
    setPixel(img, x, 1, chance(rng, 0.25) ? t.grass.light : t.grass.base);
    setPixel(img, x, 2, t.grass.base);
    setPixel(img, x, 3, chance(rng, 0.5) ? t.grass.base : t.grass.dark);
    if (chance(rng, 0.35)) setPixel(img, x, 4, t.grass.dark);
  }
}

export const paintGroundTop: TilePainter = (img, t, rng) => {
  soilFill(img, t, rng, 4, 0.1, 1);
  grassTop(img, t, rng);
};

export const paintGroundFill: TilePainter = (img, t, rng) => {
  soilFill(img, t, rng, 0, 0.1, 2);
};

function groundTopEdge(img: PixelImage, t: TileTheme, rng: Rng, side: 'left' | 'right'): void {
  paintGroundTop(img, t, rng);
  const x = side === 'left' ? 0 : LAST;
  const inner = side === 'left' ? 1 : LAST - 1;
  for (let y = 1; y <= 5; y++) setPixel(img, x, y, side === 'left' ? t.grass.base : t.grass.dark);
  setPixel(img, inner, 5, t.grass.dark);
  for (let y = 6; y <= LAST; y++) setPixel(img, x, y, t.soil.dark);
  setPixel(img, x, 0, TRANSPARENT); // góc bo tròn
}

export const paintGroundTopLeft: TilePainter = (img, t, rng) => groundTopEdge(img, t, rng, 'left');
export const paintGroundTopRight: TilePainter = (img, t, rng) => groundTopEdge(img, t, rng, 'right');

function groundSide(img: PixelImage, t: TileTheme, rng: Rng, side: 'left' | 'right'): void {
  soilFill(img, t, rng, 0, 0.1, 1);
  const x = side === 'left' ? 0 : LAST;
  const inner = side === 'left' ? 1 : LAST - 1;
  for (let y = 0; y <= LAST; y++) {
    setPixel(img, x, y, t.soil.dark);
    if (chance(rng, 0.3)) setPixel(img, inner, y, t.soil.dark);
  }
  for (let y = 2; y <= LAST; y += randInt(rng, 4, 6)) setPixel(img, x, y, t.grass.dark); // rễ, dây leo
}

export const paintGroundSideLeft: TilePainter = (img, t, rng) => groundSide(img, t, rng, 'left');
export const paintGroundSideRight: TilePainter = (img, t, rng) => groundSide(img, t, rng, 'right');

export const paintGroundDeep: TilePainter = (img, t, rng) => {
  soilFill(img, t, rng, 0, 0.28, 5);
};

export const paintPathTop: TilePainter = (img, t, rng) => {
  soilFill(img, t, rng, 0, 0.1, 0);
  if (t.path === 'paving') {
    hline(img, 0, LAST, 0, t.stone.light);
    fillRect(img, 0, 1, TILE_ART_SIZE, 3, t.stone.base);
    hline(img, 0, LAST, 4, t.stone.dark);
    for (const [jx, y0] of [
      [4, 1],
      [11, 1],
    ] as const) {
      setPixel(img, jx, y0, t.stone.dark);
      setPixel(img, jx, y0 + 1, t.stone.dark);
      setPixel(img, jx + 1, y0, t.stone.light);
    }
    setPixel(img, 8, 3, t.stone.dark);
    return;
  }
  for (let x = 0; x <= LAST; x++) {
    setPixel(img, x, 0, t.soil.light);
    setPixel(img, x, 1, chance(rng, 0.6) ? t.soil.light : t.soil.base);
    if (chance(rng, 0.15)) setPixel(img, x, 2, t.stone.base);
  }
};

type PlatformPart = 'left' | 'mid' | 'right';

function platform(img: PixelImage, t: TileTheme, part: PlatformPart): void {
  const top = t.platform === 'plank' ? t.wood : t.stone;
  hline(img, 0, LAST, 0, top.light);
  hline(img, 0, LAST, 1, top.base);
  hline(img, 0, LAST, 2, top.dark);
  setPixel(img, 7, 1, top.dark); // khe ván / mạch đá
  for (let x = 1; x <= LAST; x += 3) setPixel(img, x, 3, t.wood.dark); // mặt dưới thưa
  if (part === 'left') {
    setPixel(img, 0, 0, TRANSPARENT);
    setPixel(img, 0, 1, top.dark);
    for (let i = 0; i < 4; i++) setPixel(img, 2 + i, 3 + i, t.wood.base); // giá đỡ chéo
    for (let i = 0; i < 4; i++) setPixel(img, 2 + i, 4 + i, t.wood.dark);
  }
  if (part === 'right') {
    setPixel(img, LAST, 0, TRANSPARENT);
    setPixel(img, LAST, 1, top.dark);
    for (let i = 0; i < 4; i++) setPixel(img, LAST - 2 - i, 3 + i, t.wood.base);
    for (let i = 0; i < 4; i++) setPixel(img, LAST - 2 - i, 4 + i, t.wood.dark);
  }
}

export const paintPlatformLeft: TilePainter = (img, t) => platform(img, t, 'left');
export const paintPlatformMid: TilePainter = (img, t) => platform(img, t, 'mid');
export const paintPlatformRight: TilePainter = (img, t) => platform(img, t, 'right');

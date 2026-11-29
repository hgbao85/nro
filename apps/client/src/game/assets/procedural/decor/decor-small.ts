// `decor_sign` 16×24 (biển chỉ đường không có chữ) và `decor_rock` 24×16 (đá phiến xám ấm), ASSETS.md mục 4.10.
import { OUTLINE_COLOR } from '../key-colors';
import { addOutline } from '../outline';
import { createImage, hline, setPixel, vline, type PixelImage } from '../pixel-image';
import { ROCK_SLATE, SIGN_STONE, SIGN_WOOD } from './decor-palettes';

export const DECOR_SIGN_WIDTH = 16;
export const DECOR_SIGN_HEIGHT = 24;
export const DECOR_ROCK_WIDTH = 24;
export const DECOR_ROCK_HEIGHT = 16;

export function renderDecorSign(): PixelImage {
  const img = createImage(DECOR_SIGN_WIDTH, DECOR_SIGN_HEIGHT);
  vline(img, 7, 9, 23, SIGN_WOOD.light);
  vline(img, 8, 9, 23, SIGN_WOOD.dark);
  for (let y = 2; y <= 9; y++) {
    const tip = y >= 4 && y <= 7 ? (y === 4 || y === 7 ? 1 : 2) : 0; // đầu mũi tên chỉ sang phải
    hline(img, 1, 12 + tip, y, y === 2 ? SIGN_WOOD.light : y === 9 ? SIGN_WOOD.dark : SIGN_WOOD.base);
  }
  vline(img, 1, 3, 8, SIGN_WOOD.light);
  hline(img, 3, 6, 5, SIGN_WOOD.dark); // vân gỗ, không phải chữ
  hline(img, 8, 10, 7, SIGN_WOOD.dark);
  hline(img, 5, 10, 22, SIGN_STONE.light);
  hline(img, 4, 11, 23, SIGN_STONE.base);
  addOutline(img, OUTLINE_COLOR);
  return img;
}

type Circle = readonly [number, number, number];
const ROCK_SHAPE: readonly Circle[] = [
  [8, 10, 6],
  [15, 9, 6.5],
  [12, 12, 7.5],
];

const inRock = (x: number, y: number): boolean =>
  x >= 1 &&
  x <= DECOR_ROCK_WIDTH - 2 &&
  y >= 1 &&
  y < DECOR_ROCK_HEIGHT &&
  ROCK_SHAPE.some(([cx, cy, r]) => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r);

export function renderDecorRock(): PixelImage {
  const img = createImage(DECOR_ROCK_WIDTH, DECOR_ROCK_HEIGHT);
  for (let y = 1; y < DECOR_ROCK_HEIGHT; y++) {
    for (let x = 1; x < DECOR_ROCK_WIDTH - 1; x++) {
      if (!inRock(x, y)) continue;
      let c = ROCK_SLATE.base;
      if (!inRock(x - 1, y - 1) || !inRock(x, y - 1)) c = ROCK_SLATE.light;
      else if (!inRock(x + 1, y + 1) || y === DECOR_ROCK_HEIGHT - 1) c = ROCK_SLATE.dark;
      else if ((y === 8 && x > 6 && x < 15) || (y === 12 && x > 11 && x < 20)) c = ROCK_SLATE.dark; // lớp đá phiến
      setPixel(img, x, y, c);
    }
  }
  addOutline(img, OUTLINE_COLOR);
  return img;
}

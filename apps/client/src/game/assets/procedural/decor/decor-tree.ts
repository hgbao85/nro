// `decor_tree` 48×64 pixel art (ASSETS.md mục 4.10): thân gỗ, tán lá tròn nhiều cụm, viền ngoài; gốc (0.5, 1).
import { OUTLINE_COLOR } from '../key-colors';
import { addOutline } from '../outline';
import { alphaAt, createImage, hline, setPixel, type PixelImage } from '../pixel-image';
import { chance, createRng, hashSeed } from '../prng';
import { TREE_BARK, TREE_LEAVES } from './decor-palettes';

export const DECOR_TREE_WIDTH = 48;
export const DECOR_TREE_HEIGHT = 64;

type Circle = readonly [number, number, number];

const CANOPY: readonly Circle[] = [
  [24, 22, 14],
  [13, 29, 9],
  [35, 29, 9],
  [24, 33, 10],
  [17, 14, 8],
  [31, 13, 8],
];

const inCanopy = (x: number, y: number): boolean =>
  x >= 1 &&
  x <= DECOR_TREE_WIDTH - 2 &&
  y >= 1 &&
  CANOPY.some(([cx, cy, r]) => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r);

function paintTrunk(img: PixelImage): void {
  for (let y = 36; y < DECOR_TREE_HEIGHT; y++) {
    const flare = y >= 60 ? y - 59 : 0; // rễ loe ở gốc
    const x0 = 21 - flare;
    const x1 = 26 + flare;
    for (let x = x0; x <= x1; x++) {
      let c = TREE_BARK.base;
      if (x === x0) c = TREE_BARK.light;
      else if (x >= x1 - 1) c = TREE_BARK.dark;
      setPixel(img, x, y, c);
    }
  }
  hline(img, 23, 24, 48, TREE_BARK.dark); // mắt gỗ
  setPixel(img, 23, 47, TREE_BARK.dark);
}

function paintCanopy(img: PixelImage): void {
  const rng = createRng(hashSeed('decor_tree'));
  for (let y = 1; y < 46; y++) {
    for (let x = 1; x < DECOR_TREE_WIDTH - 1; x++) {
      if (!inCanopy(x, y)) continue;
      const litEdge = !inCanopy(x - 1, y - 1) || !inCanopy(x, y - 2);
      const shadeEdge = !inCanopy(x + 1, y + 1) || !inCanopy(x, y + 2);
      let c = TREE_LEAVES.base;
      if (litEdge) c = TREE_LEAVES.light;
      else if (shadeEdge) c = TREE_LEAVES.dark;
      else if (chance(rng, 0.1)) c = TREE_LEAVES.dark;
      else if (y < 26 && x < 26 && chance(rng, 0.08)) c = TREE_LEAVES.light;
      setPixel(img, x, y, c);
    }
  }
}

export function renderDecorTree(): PixelImage {
  const img = createImage(DECOR_TREE_WIDTH, DECOR_TREE_HEIGHT);
  paintTrunk(img);
  paintCanopy(img);
  for (let x = 21; x <= 26; x++) {
    let y = 46;
    while (y > 36 && !inCanopy(x, y - 1)) y--;
    if (alphaAt(img, x, y) > 0) setPixel(img, x, y, TREE_BARK.dark); // bóng tán lá đổ xuống thân
  }
  addOutline(img, OUTLINE_COLOR);
  return img;
}

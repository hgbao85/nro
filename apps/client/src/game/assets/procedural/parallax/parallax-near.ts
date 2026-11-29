// Lớp nền gần `bg_{theme}_near` 384×160 pixel art (ASSETS.md mục 4.9): neo ở đáy, phía trên trong suốt để thấy
// lớp xa; không dither; mọi chi tiết đặt theo vị trí quấn vòng nên mép trái khớp mép phải.
import { createImage, setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { chance, createRng, hashSeed, randInt, type Rng } from '../prng';
import {
  MEADOW_BACK_HILL,
  MEADOW_FLOWER,
  MEADOW_HILL,
  VILLAGE_HILL,
  VILLAGE_ROOF,
  VILLAGE_ROOF_DARK,
  VILLAGE_SMOKE,
  VILLAGE_TREE,
  VILLAGE_TRUNK,
  VILLAGE_WALL,
} from './parallax-palettes';
import { periodicProfile, profileRow, setWrapped, type Profile } from './periodic-noise';
import type { Shades } from '../color';

export const PARALLAX_NEAR_WIDTH = 384;
export const PARALLAX_NEAR_HEIGHT = 160;

const SMOKE_DRIFT = [0, 0, 1, 1, 1, 0, 0, -1, -1, -1] as const;

function paintHills(img: PixelImage, profile: Profile, top: number, range: number, s: Shades, rng: Rng): void {
  for (let x = 0; x < img.width; x++) {
    const y0 = profileRow(profile, x, top, range);
    const lit = y0 <= profileRow(profile, x - 1, top, range);
    for (let y = y0; y < img.height; y++) {
      let c = s.base;
      if (y < y0 + 2) c = lit ? s.light : s.base;
      else if (chance(rng, 0.025)) c = s.dark;
      setPixel(img, x, y, c);
    }
  }
}

function paintFlatBand(img: PixelImage, profile: Profile, top: number, range: number, color: Rgba): void {
  for (let x = 0; x < img.width; x++) {
    for (let y = profileRow(profile, x, top, range); y < img.height; y++) setPixel(img, x, y, color);
  }
}

function paintTree(img: PixelImage, x: number, ground: number, r: number): void {
  const cy = ground - r - 6;
  for (let y = cy; y <= ground + 2; y++) {
    setWrapped(img, x, y, VILLAGE_TRUNK);
    setWrapped(img, x + 1, y, VILLAGE_TRUNK);
  }
  const lobe = Math.round(r * 0.6);
  const inside = (dx: number, dy: number): boolean =>
    dx * dx + dy * dy <= r * r ||
    (dx + lobe) * (dx + lobe) + (dy - lobe) * (dy - lobe) <= lobe * lobe ||
    (dx - lobe) * (dx - lobe) + (dy - lobe) * (dy - lobe) <= lobe * lobe;
  for (let dy = -r; dy <= r + lobe; dy++) {
    for (let dx = -r - lobe; dx <= r + lobe; dx++) {
      if (!inside(dx, dy)) continue;
      const lit = !inside(dx - 1, dy - 1); // mép trên-trái đón sáng
      setWrapped(img, x + dx, cy + dy, lit ? VILLAGE_HILL.base : VILLAGE_TREE);
    }
  }
}

function paintHouse(img: PixelImage, x: number, ground: number): void {
  const w = 22;
  const wallTop = ground - 10;
  for (let y = wallTop; y <= ground + 2; y++) for (let i = 0; i < w; i++) setWrapped(img, x + i, y, VILLAGE_WALL);
  for (let row = 0; row < 7; row++) {
    const inset = 6 - row;
    const y = wallTop - 7 + row;
    for (let i = inset - 2; i < w - inset + 2; i++)
      setWrapped(img, x + i, y, row === 6 ? VILLAGE_ROOF_DARK : VILLAGE_ROOF);
  }
  const chimneyX = x + w - 7;
  for (let y = wallTop - 11; y < wallTop - 4; y++) {
    setWrapped(img, chimneyX, y, VILLAGE_ROOF_DARK);
    setWrapped(img, chimneyX + 1, y, VILLAGE_ROOF_DARK);
  }
  for (let k = 0; k < 26; k++) {
    if (k % 4 === 3) continue; // khói thành từng cụm
    const drift = SMOKE_DRIFT[k % SMOKE_DRIFT.length] ?? 0;
    const y = wallTop - 13 - k;
    setWrapped(img, chimneyX + drift, y, VILLAGE_SMOKE);
    if (k < 12) setWrapped(img, chimneyX + drift + 1, y, VILLAGE_SMOKE);
  }
}

export function renderVillageNear(): PixelImage {
  const img = createImage(PARALLAX_NEAR_WIDTH, PARALLAX_NEAR_HEIGHT);
  const rng = createRng(hashSeed('bg_village_near'));
  const hills = periodicProfile(rng, PARALLAX_NEAR_WIDTH, [
    { cells: 4, amp: 1 },
    { cells: 12, amp: 0.3 },
  ]);
  const top = 76;
  const range = 36;
  for (let i = 0; i < 10; i++) {
    const x = i * 38 + randInt(rng, 0, 14);
    if (i === 2 || i === 7) continue; // chừa chỗ cho mái nhà
    paintTree(img, x, profileRow(hills, x, top, range) + 2, randInt(rng, 7, 11));
  }
  for (const x of [84, 262]) paintHouse(img, x, profileRow(hills, x + 11, top, range) + 2);
  paintHills(img, hills, top, range, VILLAGE_HILL, rng);
  return img;
}

export function renderMeadowNear(): PixelImage {
  const img = createImage(PARALLAX_NEAR_WIDTH, PARALLAX_NEAR_HEIGHT);
  const rng = createRng(hashSeed('bg_meadow_near'));
  const back = periodicProfile(rng, PARALLAX_NEAR_WIDTH, [
    { cells: 3, amp: 1 },
    { cells: 8, amp: 0.4 },
  ]);
  const front = periodicProfile(rng, PARALLAX_NEAR_WIDTH, [
    { cells: 4, amp: 1 },
    { cells: 16, amp: 0.25 },
  ]);
  paintFlatBand(img, back, 54, 32, MEADOW_BACK_HILL);
  const top = 82;
  const range = 34;
  paintHills(img, front, top, range, MEADOW_HILL, rng);
  for (let x = 0; x < PARALLAX_NEAR_WIDTH; x += 3) {
    const bx = x + randInt(rng, 0, 1);
    const y0 = profileRow(front, bx, top, range);
    const h = randInt(rng, 3, 5);
    for (let k = 1; k <= h; k++) setWrapped(img, bx + Math.floor(k / 2), y0 - k, MEADOW_HILL.base); // cỏ nghiêng theo gió
  }
  for (let i = 0; i < 70; i++) {
    const x = randInt(rng, 0, PARALLAX_NEAR_WIDTH - 1);
    const y = profileRow(front, x, top, range) + randInt(rng, 4, 40);
    setWrapped(img, x, y, MEADOW_FLOWER); // hoa dại vàng nhạt, cụm 2–3 bông
    setWrapped(img, x + 2, y + 1, MEADOW_FLOWER);
    if (chance(rng, 0.5)) setWrapped(img, x + 1, y - 1, MEADOW_FLOWER);
  }
  return img;
}

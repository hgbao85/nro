// Lớp nền xa `bg_{theme}_far` 384×320 pixel art (ASSETS.md mục 4.9): trời theo dải (dither 2 hàng ở ranh giới,
// chỉ lớp xa được dither), núi/đồi xa; lặp ngang liền mạch nhờ nhiễu tuần hoàn và vẽ quấn vòng.
import { createImage, setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { createRng, hashSeed } from '../prng';
import {
  MEADOW_CLOUD,
  MEADOW_CLOUD_SHADOW,
  MEADOW_FAR_HILL,
  MEADOW_FAR_HILL_LIGHT,
  MEADOW_SKY_HORIZON,
  MEADOW_SKY_MID,
  MEADOW_SKY_TOP,
  VILLAGE_MOUNTAIN,
  VILLAGE_SKY_BLUE,
  VILLAGE_SKY_PEACH,
  VILLAGE_SKY_PINK,
  VILLAGE_SUN,
} from './parallax-palettes';
import { periodicProfile, profileRow, setWrapped, type Profile } from './periodic-noise';

export const PARALLAX_FAR_WIDTH = 384;
export const PARALLAX_FAR_HEIGHT = 320;

interface SkyBand {
  readonly color: Rgba;
  readonly end: number; // hàng cuối của dải (gồm)
}

function paintSky(img: PixelImage, bands: readonly SkyBand[]): void {
  for (let y = 0; y < img.height; y++) {
    const idx = bands.findIndex((b) => y <= b.end);
    const band = bands[idx === -1 ? bands.length - 1 : idx];
    if (band === undefined) continue;
    const next = bands[idx + 1];
    const prev = bands[idx - 1];
    for (let x = 0; x < img.width; x++) {
      const checker = (x + y) % 2 === 0;
      let c = band.color;
      if (next !== undefined && y >= band.end - 1 && checker) c = next.color;
      else if (prev !== undefined && y <= prev.end + 2 && checker) c = prev.color;
      setPixel(img, x, y, c);
    }
  }
}

/** Dãy núi/đồi: tô từ đường đỉnh xuống đáy; sườn quay về bên trái (đón sáng) có viền sáng 2 px. */
function paintRange(img: PixelImage, profile: Profile, top: number, range: number, fill: Rgba, ridge: Rgba): void {
  for (let x = 0; x < img.width; x++) {
    const y0 = profileRow(profile, x, top, range);
    const litSlope = y0 <= profileRow(profile, x - 1, top, range);
    for (let y = y0; y < img.height; y++) setPixel(img, x, y, litSlope && y < y0 + 2 ? ridge : fill);
  }
}

function paintDisc(img: PixelImage, cx: number, cy: number, r: number, color: Rgba): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) setPixel(img, x, y, color);
    }
  }
}

interface CloudBand {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly thickness: number;
}

/** Mây dải dài: bề dày theo parabol (hai đầu thon), hàng dưới cùng là bóng mây. */
function paintCloud(img: PixelImage, cloud: CloudBand): void {
  for (let i = 0; i < cloud.length; i++) {
    const u = (2 * i - cloud.length) / cloud.length;
    const t = Math.max(1, Math.round(cloud.thickness * (1 - u * u)));
    const top = cloud.y - Math.floor(t / 2);
    for (let k = 0; k < t; k++) {
      setWrapped(img, cloud.x + i, top + k, k === t - 1 && t > 2 ? MEADOW_CLOUD_SHADOW : MEADOW_CLOUD);
    }
  }
}

const MEADOW_CLOUDS: readonly CloudBand[] = [
  { x: 24, y: 72, length: 136, thickness: 11 },
  { x: 214, y: 46, length: 96, thickness: 9 },
  { x: 300, y: 120, length: 156, thickness: 12 },
  { x: 120, y: 160, length: 108, thickness: 9 },
];

export function renderVillageFar(): PixelImage {
  const img = createImage(PARALLAX_FAR_WIDTH, PARALLAX_FAR_HEIGHT);
  paintSky(img, [
    { color: VILLAGE_SKY_BLUE, end: 105 },
    { color: VILLAGE_SKY_PINK, end: 165 },
    { color: VILLAGE_SKY_PEACH, end: PARALLAX_FAR_HEIGHT - 1 },
  ]);
  paintDisc(img, 306, 158, 14, VILLAGE_SUN);
  const rng = createRng(hashSeed('bg_village_far'));
  const back = periodicProfile(rng, PARALLAX_FAR_WIDTH, [
    { cells: 4, amp: 1 },
    { cells: 8, amp: 0.6 },
    { cells: 16, amp: 0.25 },
  ]);
  const front = periodicProfile(rng, PARALLAX_FAR_WIDTH, [
    { cells: 6, amp: 1 },
    { cells: 12, amp: 0.5 },
    { cells: 24, amp: 0.2 },
  ]);
  paintRange(img, back, 140, 70, VILLAGE_MOUNTAIN.light, VILLAGE_MOUNTAIN.light);
  paintRange(img, front, 196, 50, VILLAGE_MOUNTAIN.base, VILLAGE_MOUNTAIN.light);
  return img;
}

export function renderMeadowFar(): PixelImage {
  const img = createImage(PARALLAX_FAR_WIDTH, PARALLAX_FAR_HEIGHT);
  paintSky(img, [
    { color: MEADOW_SKY_TOP, end: 119 },
    { color: MEADOW_SKY_MID, end: 199 },
    { color: MEADOW_SKY_HORIZON, end: PARALLAX_FAR_HEIGHT - 1 },
  ]);
  for (const cloud of MEADOW_CLOUDS) paintCloud(img, cloud);
  const rng = createRng(hashSeed('bg_meadow_far'));
  const hills = periodicProfile(rng, PARALLAX_FAR_WIDTH, [
    { cells: 3, amp: 1 },
    { cells: 8, amp: 0.4 },
  ]);
  paintRange(img, hills, 212, 44, MEADOW_FAR_HILL, MEADOW_FAR_HILL_LIGHT);
  return img;
}

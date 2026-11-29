// Công cụ vẽ dùng chung cho lớp thân: chi (tay/chân), thân, đầu. Vùng biến đổi theo ngoại hình vẽ bằng màu khoá;
// chi tiết cố định của tộc (mắt, rune, vân, sừng) lấy màu từ races.ts.
import type { Race } from '@dw/shared';
import { RACES } from '@dw/shared';
import { hexToRgba, shadesOf, type Shades } from '../color';
import { KEY_COLORS } from '../key-colors';
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { limbOffset, type LimbRig, type Rig, type Span } from './rig';

export const SKIN = KEY_COLORS.skin;
export const HAIR = KEY_COLORS.hair;
export const OUTFIT = KEY_COLORS.outfit;
export const TRIM = KEY_COLORS.trim;

/** Màu cố định của tộc (không đổi theo ngoại hình). */
export interface RaceFixedColors {
  readonly eyes: Rgba;
  readonly rune: Rgba | undefined;
  readonly crystal: Rgba | undefined;
  readonly vein: Rgba | undefined;
  readonly horn: Shades | undefined;
}

export function raceFixedColors(race: Race): RaceFixedColors {
  const p = RACES[race].palette;
  const opt = (hex: string | undefined): Rgba | undefined => (hex === undefined ? undefined : hexToRgba(hex));
  return {
    eyes: hexToRgba(p.eyes),
    rune: opt(p.accents.rune),
    crystal: opt(p.accents.crystal),
    vein: opt(p.accents.vein),
    horn: p.accents.horn === undefined ? undefined : shadesOf(p.accents.horn),
  };
}

/** Màu của ô (hàng i trên tổng `rows`, cột c trên bề rộng w); undefined = bỏ qua. */
export type LimbColor = (i: number, rows: number, c: number, w: number) => Rgba | undefined;

export function paintLimb(img: PixelImage, limb: LimbRig, color: LimbColor): void {
  const rows = limb.y1 - limb.y0 + 1;
  for (let i = 0; i < rows; i++) {
    const off = limbOffset(limb, i);
    for (let c = 0; c < limb.w; c++) {
      const col = color(i, rows, c, limb.w);
      if (col !== undefined) setPixel(img, limb.x + off + c, limb.y0 + i, col);
    }
  }
}

/** Đầu mút của chi: cột trái và hàng cuối. */
export function limbTip(limb: LimbRig): { x: number; y: number } {
  return { x: limb.x + limbOffset(limb, limb.y1 - limb.y0), y: limb.y1 };
}

/** Mũi giày nhô 1 pixel về phía trước ở hàng chân. */
export function paintToe(img: PixelImage, leg: LimbRig, color: Rgba): void {
  const tip = limbTip(leg);
  setPixel(img, tip.x + leg.w, tip.y, color);
}

export type TorsoColor = (x: number, y: number, span: Span, row: number) => Rgba | undefined;

export function paintTorso(img: PixelImage, rig: Rig, color: TorsoColor): void {
  for (let y = rig.torsoTop; y <= rig.hipY; y++) {
    const span = rig.torsoSpan(y);
    if (span === undefined) continue;
    for (let x = span.x0; x <= span.x1; x++) {
      const c = color(x, y, span, y - rig.torsoTop);
      if (c !== undefined) setPixel(img, x, y, c);
    }
  }
}

/** Tô thân 3 sắc độ: hàng trên và cột trái sáng, cột phải tối (nguồn sáng trên-trái). */
export const shadedTorso =
  (s: Shades): TorsoColor =>
  (x, _y, span, row) =>
    row === 0 || x === span.x0 ? s.light : x === span.x1 ? s.dark : s.base;

export interface HeadOptions {
  readonly eyes: Rgba;
  readonly glowSkin?: boolean; // da phát sáng nhẹ: vùng sắc độ sáng rộng hơn (Linh Tộc)
}

/** Đầu nhìn 3/4 sang phải: mặt ở cột phải, mũi nhô 1 pixel, tai và gáy tối. Dáng nữ mắt cao 2 pixel. */
export function paintHead(img: PixelImage, rig: Rig, opts: HeadOptions): void {
  const { x, y, w, h } = rig.head;
  const x1 = x + w - 1;
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx <= x1; xx++) {
      let c = SKIN.base; // cằm và gáy tối, vùng trán/má phía trước sáng
      if (yy === y + h - 1 || xx === x) c = SKIN.dark;
      else if (opts.glowSkin === true ? xx >= x1 - 3 && yy <= y + 5 : xx === x1 - 1 && yy <= y + 3) c = SKIN.light;
      setPixel(img, xx, yy, c);
    }
  }
  setPixel(img, x, y + h - 1, 0); // bo góc gáy-cằm
  setPixel(img, x1, y + h - 1, SKIN.dark);
  setPixel(img, x1 + 1, y + 5, SKIN.base); // mũi
  setPixel(img, x + 2, y + 4, SKIN.dark); // tai
  setPixel(img, x + 2, y + 5, SKIN.dark);
  const eyeX = x1 - 2;
  setPixel(img, eyeX, y + 4, opts.eyes);
  if (rig.shape.female) setPixel(img, eyeX, y + 3, opts.eyes);
}

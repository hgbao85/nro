// Dáng người theo tộc × giới tính (ASSETS.md mục 4.2, 4.7; D-40): khung 32×32, chân chạm hàng 31, thân từ gót tới
// đỉnh đầu 22 pixel art (hàng 10..31), rộng khoảng 10 pixel art. Dáng nữ vai hẹp hơn dáng nam cùng tộc, đầu to hơn
// tương đối. Hai dáng dùng chung frame, gốc, đường chân và chiều cao thân.
import type { Gender, Race } from '@dw/shared';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface BodyShape {
  readonly head: Box;
  readonly torsoTop: number; // hàng vai
  readonly shoulderW: number; // độ rộng chẵn, căn giữa trục x = 15.5
  readonly chestW: number;
  readonly waistW: number;
  readonly hipW: number;
  readonly legBackX: number;
  readonly legFrontX: number;
  readonly legW: number;
  readonly armW: number;
  readonly lean: number; // đổ người về trước (Huyết Tộc)
  readonly female: boolean;
}

export const HEAD_TOP = 10;
export const GROUND_Y = 31; // hàng đế giày
export const HIP_Y = 24; // hàng đai/hông
export const LEG_TOP = 25;
export const BODY_CENTER_X = 16; // cột bên phải trục giữa 15.5

interface GenderBase {
  head: Box;
  torsoTop: number;
  shoulderW: number;
  chestW: number;
  waistW: number;
  hipW: number;
}

const GENDER_BASE: Readonly<Record<Gender, GenderBase>> = {
  MALE: { head: { x: 12, y: HEAD_TOP, w: 8, h: 8 }, torsoTop: 18, shoulderW: 10, chestW: 8, waistW: 8, hipW: 8 },
  FEMALE: { head: { x: 11, y: HEAD_TOP, w: 9, h: 9 }, torsoTop: 19, shoulderW: 8, chestW: 8, waistW: 6, hipW: 8 },
};

interface RaceBuild {
  shoulder: number;
  chest: number;
  legSpread: number;
  lean: number;
}

const RACE_BUILD: Readonly<Record<Race, RaceBuild>> = {
  HUMAN: { shoulder: 0, chest: 0, legSpread: 0, lean: 0 }, // cân đối
  SPIRIT: { shoulder: -2, chest: -2, legSpread: 0, lean: 0 }, // thanh mảnh
  BLOOD: { shoulder: 2, chest: 2, legSpread: 1, lean: 1 }, // vai rộng, thân chắc, đổ người về trước
};

export function bodyShape(race: Race, gender: Gender): BodyShape {
  const g = GENDER_BASE[gender];
  const r = RACE_BUILD[race];
  return {
    head: g.head,
    torsoTop: g.torsoTop,
    shoulderW: g.shoulderW + r.shoulder,
    chestW: Math.max(6, g.chestW + r.chest),
    waistW: g.waistW,
    hipW: g.hipW,
    legBackX: 13 - r.legSpread,
    legFrontX: 16 + r.legSpread,
    legW: 3,
    armW: 2,
    lean: r.lean,
    female: gender === 'FEMALE',
  };
}

/** Cột đầu/cuối (gồm) của một dải rộng `width` căn giữa trục thân. */
export function spanX(width: number): { x0: number; x1: number } {
  const x0 = BODY_CENTER_X - width / 2;
  return { x0, x1: x0 + width - 1 };
}

/** Độ rộng thân tại hàng `y` (chưa tính tư thế): vai 2 hàng, ngực, eo, hông ở hàng HIP_Y. */
export function torsoWidthAt(shape: BodyShape, y: number): number | undefined {
  if (y < shape.torsoTop || y > HIP_Y) return undefined;
  const row = y - shape.torsoTop;
  if (y === HIP_Y) return shape.hipW;
  if (row < 2) return shape.shoulderW;
  if (row < (shape.female ? 3 : 4)) return shape.chestW;
  return shape.waistW;
}

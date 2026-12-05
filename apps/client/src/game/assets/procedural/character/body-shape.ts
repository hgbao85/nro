// Dáng người chibi theo tộc × giới tính (D-48, ASSETS.md mục 4.2, 4.7; D-40): khung 32×32, chân chạm hàng 31, thân
// từ gót tới đỉnh đầu 22 pixel art (hàng 10..31). Đầu cao 10 pixel art (đầu : thân ≈ 1 : 2,2), rộng 10 ở dáng nam,
// 11 ở dáng nữ (mặt tròn hơn, mắt xa nhau hơn); thân áo 6 hàng (20..25), chân 6 hàng (26..31). Dáng nữ vai hẹp hơn.
import type { Gender, Race } from '@dw/shared';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface BodyShape {
  readonly race: Race;
  readonly female: boolean;
  readonly head: Box;
  readonly torsoTop: number; // hàng vai
  readonly torsoRows: readonly number[]; // độ rộng thân (chẵn) từ hàng vai tới HIP_Y
  readonly shoulderW: number;
  readonly backLegX: number; // cột giữa của chân sau (chân 3 cột)
  readonly frontLegX: number; // cột giữa của chân trước
  readonly lean: number; // đổ người về trước sẵn có của tộc
}

export const HEAD_TOP = 10;
export const HEAD_H = 10;
export const TORSO_TOP = 20;
export const BELT_Y = 24; // hàng đai võ phục
export const HIP_Y = 25; // vạt áo / hông
export const LEG_TOP = 26;
export const GROUND_Y = 31; // hàng đế giày
export const BODY_CENTER_X = 16; // cột bên phải trục giữa 15.5
export const HEAD_FRONT_X = 20; // cột trước của mặt (cả hai dáng)
export const ARM_W = 2; // tay rộng 2 pixel; chân rộng 3 pixel (limb-kit.ts)

/** Độ rộng thân theo hàng 20..25: vai, vai, ngực, eo, đai, hông. */
const TORSO_ROWS: Readonly<Record<Race, Readonly<Record<Gender, readonly number[]>>>> = {
  HUMAN: { MALE: [8, 8, 8, 8, 8, 8], FEMALE: [6, 6, 6, 6, 6, 8] }, // cân đối
  SPIRIT: { MALE: [8, 8, 8, 6, 6, 8], FEMALE: [6, 6, 6, 4, 4, 6] }, // thanh mảnh, eo thắt
  BLOOD: { MALE: [10, 10, 10, 8, 8, 8], FEMALE: [8, 8, 8, 6, 6, 8] }, // vai rộng, thân chắc
};

const LEG_SPREAD: Readonly<Record<Race, number>> = { HUMAN: 0, SPIRIT: 0, BLOOD: 1 };
const RACE_LEAN: Readonly<Record<Race, number>> = { HUMAN: 0, SPIRIT: 0, BLOOD: 1 };

export function bodyShape(race: Race, gender: Gender): BodyShape {
  const female = gender === 'FEMALE';
  const w = female ? 11 : 10;
  const rows = TORSO_ROWS[race][gender];
  const spread = LEG_SPREAD[race];
  return {
    race,
    female,
    head: { x: HEAD_FRONT_X - w + 1, y: HEAD_TOP, w, h: HEAD_H },
    torsoTop: TORSO_TOP,
    torsoRows: rows,
    shoulderW: rows[0] ?? 8,
    backLegX: 13 - spread,
    frontLegX: 18 + spread,
    lean: RACE_LEAN[race],
  };
}

/** Cột đầu/cuối (gồm) của một dải rộng `width` căn giữa trục thân. */
export function spanX(width: number): { x0: number; x1: number } {
  const x0 = BODY_CENTER_X - width / 2;
  return { x0, x1: x0 + width - 1 };
}

/** Độ rộng thân tại hàng `y` (chưa đặt tư thế). */
export function torsoWidthAt(shape: BodyShape, y: number): number | undefined {
  if (y < shape.torsoTop || y > HIP_Y) return undefined;
  return shape.torsoRows[y - shape.torsoTop];
}

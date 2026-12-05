// Võ phục dùng chung cho 3 tộc (D-48): áo võ cộc tay hoặc sát nách, cổ áo vạt chéo, đai thắt nút buông 2 vạt (trễ
// nhịp theo `rig.tail`), băng quấn cổ tay và cổ chân, quần võ, giày vải. Màu: OUTFIT = màu chính, TRIM = đai/viền/băng.
import type { Shades } from '../color';
import { KEY_COLORS, KEY_REGIONS } from '../key-colors';
import { getPixel, setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { LEG_TOP } from './body-shape';
import {
  ARM_STAMP,
  fromEnd,
  LEG_STAMP,
  onShadowEdge,
  paintCells,
  traceLimb,
  type CellColor,
  type LimbCell,
  type LimbShape,
} from './limb-kit';
import { OUTFIT, SKIN, TRIM } from './paint-kit';
import type { ArmRig, LegRig, Rig } from './rig';

export interface ArmStyle {
  readonly sleeve: number; // số tem từ vai phủ tay áo (0 = sát nách)
  readonly sleeveShades?: Shades; // mặc định OUTFIT
  readonly wrap: boolean; // băng quấn cổ tay
  readonly skin?: (front: boolean, cell: LimbCell, limb: LimbShape) => Rgba | undefined;
}

function armShape(arm: ArmRig): LimbShape {
  return traceLimb([arm.shoulder, arm.elbow, arm.hand], ARM_STAMP);
}

/** Màu tối của vật liệu khoá (da, tóc, áo, viền); màu khác giữ nguyên. */
function darkOf(c: Rgba): Rgba {
  for (const region of KEY_REGIONS) {
    const s = KEY_COLORS[region];
    if (c === s.light || c === s.base || c === s.dark) return s.dark;
  }
  return c;
}

/** Nét viền trong: tô sắc độ tối lên phần thân nằm sát chi (trái/dưới/phải), để tay trước tách khỏi thân áo. */
function contourUnder(img: PixelImage, limb: LimbShape, skipTop = 1): void {
  for (const cell of limb.cells) {
    if (cell.step < skipTop) continue;
    for (const [dx, dy] of [
      [-1, 0],
      [0, 1],
      [1, 0],
    ] as const) {
      const x = cell.x + dx;
      const y = cell.y + dy;
      if (limb.has(x, y)) continue;
      const c = getPixel(img, x, y);
      if ((c & 0xff) !== 0) setPixel(img, x, y, darkOf(c));
    }
  }
}

/** Tay: tay áo ở gốc, da trần, băng quấn sát nắm đấm, nắm đấm 2×2 (đốt tay sáng ở tay trước). */
export function paintArm(img: PixelImage, arm: ArmRig, front: boolean, style: ArmStyle): LimbShape {
  const limb = armShape(arm);
  if (front) contourUnder(img, limb, style.sleeve);
  const sleeve = style.sleeveShades ?? OUTFIT;
  const color: CellColor = (cell, l) => {
    const end = fromEnd(cell, l);
    const shadow = !front || onShadowEdge(l, cell.x, cell.y);
    if (end === 0) return undefined; // nắm đấm vẽ riêng
    if (cell.step < style.sleeve) return shadow ? sleeve.dark : sleeve.base;
    if (style.wrap && end === 1) return shadow ? TRIM.dark : TRIM.base;
    const custom = style.skin?.(front, cell, l);
    if (custom !== undefined) return custom;
    return shadow ? SKIN.dark : SKIN.base;
  };
  paintCells(img, limb, color);
  const { x, y } = arm.hand;
  setPixel(img, x, y, front ? SKIN.light : SKIN.base);
  setPixel(img, x + 1, y, front ? SKIN.base : SKIN.dark);
  setPixel(img, x, y + 1, front ? SKIN.base : SKIN.dark);
  setPixel(img, x + 1, y + 1, SKIN.dark);
  return limb;
}

export interface LegStyle {
  readonly cloth: Shades; // ống quần
  readonly wrap: boolean; // băng quấn cổ chân
  readonly shoe: Rgba;
}

/** Ống quần màu áo, băng cổ chân màu viền, giày vải cùng tông áo (sắc độ tối). */
export const GI_LEGS: LegStyle = { cloth: OUTFIT, wrap: true, shoe: OUTFIT.dark };

/** Chân: ống quần võ rộng 3 pixel, gối sáng ở chân trước, băng cổ chân, giày vải mũi nhô về trước. */
export function paintLeg(img: PixelImage, leg: LegRig, front: boolean, style: LegStyle): LimbShape {
  const limb = traceLimb([leg.hip, leg.knee, leg.foot], LEG_STAMP);
  const color: CellColor = (cell, l) => {
    const end = fromEnd(cell, l);
    if (end === 0) return style.shoe;
    if (style.wrap && end === 1) return front && !onShadowEdge(l, cell.x, cell.y) ? TRIM.base : TRIM.dark;
    if (!front) return style.cloth.dark;
    if (cell.x === leg.knee.x - 1 && cell.y === leg.knee.y) return style.cloth.light;
    return onShadowEdge(l, cell.x, cell.y) ? style.cloth.dark : style.cloth.base;
  };
  paintCells(img, limb, color);
  setPixel(img, leg.foot.x + 2, leg.foot.y, style.shoe); // mũi giày
  return limb;
}

/** Đũng quần: lấp khoảng giữa hai chân ở hàng đầu chân. */
export function paintCrotch(img: PixelImage, rig: Rig, cloth: Shades): void {
  const y = LEG_TOP + rig.dy;
  for (let x = rig.backLeg.hip.x; x <= rig.frontLeg.hip.x; x++) setPixel(img, x, y, cloth.dark);
}

/** Cổ áo vạt chéo: da ngực lộ hình chữ V, nẹp áo (TRIM) chạy chéo từ cổ xuống đai về phía trước. */
export function paintCrossCollar(img: PixelImage, rig: Rig, open: number): void {
  const top = rig.torsoTop;
  const span = rig.torsoSpan(top);
  if (span === undefined) return;
  const cx = span.x1 - 3;
  for (let r = 0; r < 4; r++) {
    const s = rig.torsoSpan(top + r);
    if (s === undefined) continue;
    const lx = Math.min(s.x1, cx + r - (span.x0 - s.x0));
    setPixel(img, lx, top + r, r === 0 ? TRIM.light : TRIM.base);
    if (r < open)
      for (let x = lx + 1; x <= Math.min(s.x1 - 1, lx + open - r); x++) setPixel(img, x, top + r, SKIN.base);
  }
}

/** Đai thắt nút ở phía trước, 2 vạt buông xuống bay về sau theo `rig.tail`. */
export function paintBelt(img: PixelImage, rig: Rig, tails = 2): void {
  const span = rig.torsoSpan(rig.beltY);
  if (span === undefined) return;
  for (let x = span.x0; x <= span.x1; x++) setPixel(img, x, rig.beltY, x === span.x0 ? TRIM.light : TRIM.base);
  const knot = span.x1 - 1;
  setPixel(img, knot, rig.beltY, TRIM.light); // nút thắt
  const sway = Math.max(-2, Math.min(0, rig.tail.dx));
  const lift = rig.tail.dy < 0 ? -1 : 0;
  const len = tails >= 2 ? 3 : 2;
  for (let k = 1; k <= len; k++) {
    const drift = Math.round((sway * k) / len);
    const yy = rig.beltY + k + (k === len ? lift : 0);
    setPixel(img, knot + drift, yy, k === len ? TRIM.dark : TRIM.base);
    if (tails >= 2 && k < len) setPixel(img, knot + 1 + drift + (k === 2 ? 1 : 0), yy, TRIM.dark);
  }
}

// Lớp thân Linh Tộc (D-48, ASSETS.md mục 4.7): võ phục pha áo choàng tu sĩ; da bạc oải hương phát sáng nhẹ, rune
// ngọc lam trên trán và cẳng tay/mu bàn tay; cả hai dáng có băng quấn cổ tay, cổ chân và giày võ (D-48 ý 4). Hai dáng
// khác hẳn nhau ở bóng đen (QA M2): nam vai rộng, áo sát nách, khăn choàng chéo ngực với vạt khăn bay sau lưng,
// vạt choàng tới gối xẻ đôi; nữ eo thắt, tay áo lửng loe ở khuỷu, áo choàng xoè chữ A tới mắt cá kéo đuôi ra sau,
// xẻ tà trước lộ chân trước. Không da xanh lá, không vật nhô như ăng-ten (LEGAL.md mục 4).
import { setPixel, type PixelImage } from '../pixel-image';
import { GROUND_Y } from './body-shape';
import { headCol, paintHead } from './face';
import { GI_LEGS, paintArm, paintBelt, paintCrotch, paintLeg, type ArmStyle } from './gi-kit';
import { fromEnd, onShadowEdge } from './limb-kit';
import { celTorso, OUTFIT, paintTorso, TRIM, type RaceFixedColors } from './paint-kit';
import { paintFlaredCuff, paintRobeSkirt } from './robe-kit';
import type { Rig } from './rig';

/** Tay có rune ngọc lam trên cẳng tay; `sleeve` tem tay áo từ vai (0 = sát nách). */
function runeArm(fixed: RaceFixedColors, sleeve: number): ArmStyle {
  return {
    sleeve,
    wrap: true,
    skin: (front, cell, limb) =>
      front && fixed.rune !== undefined && fromEnd(cell, limb) === 3 && !onShadowEdge(limb, cell.x, cell.y)
        ? fixed.rune
        : undefined,
  };
}

/** Tay áo cộc của áo choàng nữ: 2 tem từ vai (nửa cánh tay trên), cổ tay áo loe. */
const ROBE_SLEEVE = 2;

/** Dải khăn choàng chéo ngực từ vai sau xuống hông trước (áo tu sĩ). */
function paintSash(img: PixelImage, rig: Rig): void {
  for (let r = 0; r <= rig.beltY - rig.torsoTop; r++) {
    const span = rig.torsoSpan(rig.torsoTop + r);
    if (span === undefined) continue;
    const x = Math.min(span.x1, span.x0 + 1 + r);
    setPixel(img, x, rig.torsoTop + r, r === 0 ? TRIM.light : TRIM.base);
    if (x + 1 <= span.x1) setPixel(img, x + 1, rig.torsoTop + r, TRIM.dark);
  }
}

/** Cổ áo cao của áo choàng nữ; nếp vạt chéo về phía trước tô sắc độ tối. */
function paintRobeCollar(img: PixelImage, rig: Rig): void {
  const span = rig.torsoSpan(rig.torsoTop);
  if (span === undefined) return;
  for (let x = span.x0; x <= span.x1; x++) setPixel(img, x, rig.torsoTop, x <= span.x0 + 1 ? TRIM.light : TRIM.base);
  for (let r = 1; r < rig.beltY - rig.torsoTop; r++) {
    const s = rig.torsoSpan(rig.torsoTop + r);
    if (s !== undefined) setPixel(img, Math.max(s.x0, s.x1 - r), rig.torsoTop + r, OUTFIT.dark);
  }
}

/**
 * Vạt khăn choàng (đầu kia của dải khăn chéo ngực) buông từ vai sau chéo ra sau lưng: rộng 2 pixel, nhô sau lưng
 * 2–4 pixel ở các hàng 21–27 (dấu hiệu bóng đen riêng của Linh Tộc nam, A-283), bay theo `rig.tail`.
 */
function paintShawlFlap(img: PixelImage, rig: Rig): void {
  const span = rig.torsoSpan(rig.torsoTop);
  if (span === undefined) return;
  const len = rig.hipY - rig.torsoTop + 3;
  for (let k = 0; k < len; k++) {
    const t = k / len;
    const x = span.x0 - 2 - Math.floor((k * 5) / len) + Math.round(rig.tail.dx * t);
    const y = rig.torsoTop + k + Math.round(Math.min(0, rig.tail.dy) * t);
    const tip = k === len - 1;
    setPixel(img, x, y, tip ? TRIM.dark : TRIM.base);
    setPixel(img, x + 1, y, TRIM.dark);
    if (k < 2) setPixel(img, x + 2, y, TRIM.base); // gốc khăn vắt qua vai
  }
}

function paintRune(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  if (fixed.rune === undefined) return;
  const { x, y } = rig.head;
  const c = x + headCol(6, rig.shape.female);
  setPixel(img, c, y + 3, fixed.rune); // rune giữa trán
  setPixel(img, c, y + 4, fixed.rune);
}

export function paintSpiritBody(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  if (rig.shape.female) {
    const arm = runeArm(fixed, ROBE_SLEEVE);
    const back = paintArm(img, rig.backArm, false, arm);
    paintFlaredCuff(img, back, ROBE_SLEEVE, false);
    paintLeg(img, rig.backLeg, false, GI_LEGS);
    paintLeg(img, rig.frontLeg, true, GI_LEGS);
    paintRobeSkirt(img, rig, { bottom: GROUND_Y - 1, train: 3, flare: 2, split: false, slit: true });
    paintTorso(img, rig, celTorso(OUTFIT));
    paintRobeCollar(img, rig);
    paintBelt(img, rig);
    paintHead(img, rig, { eyes: fixed.eyes, glowSkin: true });
    paintRune(img, rig, fixed);
    const front = paintArm(img, rig.frontArm, true, arm);
    paintFlaredCuff(img, front, ROBE_SLEEVE, true);
    return;
  }
  const arm = runeArm(fixed, 0);
  paintArm(img, rig.backArm, false, arm);
  paintLeg(img, rig.backLeg, false, GI_LEGS);
  paintLeg(img, rig.frontLeg, true, GI_LEGS);
  paintCrotch(img, rig, OUTFIT);
  paintRobeSkirt(img, rig, { bottom: GROUND_Y - 3, train: 2, flare: 1, split: true, slit: false });
  paintShawlFlap(img, rig);
  paintTorso(img, rig, celTorso(OUTFIT));
  paintSash(img, rig);
  paintBelt(img, rig);
  paintHead(img, rig, { eyes: fixed.eyes, glowSkin: true });
  paintRune(img, rig, fixed);
  paintArm(img, rig.frontArm, true, arm);
}

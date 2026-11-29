// Lớp thân Huyết Tộc (ASSETS.md mục 4.7): vai rộng, thân chắc, đổ người về trước; da xám tro với vân đỏ dọc cánh
// tay và cổ; mắt đỏ; hai sừng ngắn cong màu xương sẫm; giáp tấm ghép mảnh viền đỏ thẫm, găng và giày bọc giáp.
// Không đuôi, không thiết bị đeo ở mắt, không giáp vai quá khổ (LEGAL.md mục 4).
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { OUTFIT, paintHead, paintLimb, paintToe, paintTorso, SKIN, TRIM, type RaceFixedColors } from './paint-kit';
import type { LimbRig, Rig } from './rig';

function paintArmouredArm(img: PixelImage, arm: LimbRig, front: boolean, vein: Rgba | undefined): void {
  paintLimb(img, arm, (i, rows, c) => {
    if (i === rows - 1) return OUTFIT.dark; // găng giáp
    if (i === 3) return front ? TRIM.base : TRIM.dark; // viền găng
    if (i > 3) return front ? (c === 0 ? OUTFIT.light : OUTFIT.base) : OUTFIT.dark;
    if (front && vein !== undefined && ((i === 1 && c === 1) || (i === 2 && c === 0))) return vein; // vân đỏ
    return front ? (c === 0 ? SKIN.light : SKIN.base) : SKIN.dark;
  });
}

function paintGreave(img: PixelImage, leg: LimbRig, front: boolean): void {
  paintLimb(img, leg, (i, rows, c, w) => {
    if (i === rows - 1) return OUTFIT.dark; // giày giáp
    if (i === rows - 2) return front ? TRIM.base : TRIM.dark; // viền cổ giày
    if (i === 1 && c === w - 1) return front ? TRIM.light : TRIM.dark; // giáp gối
    if (!front) return OUTFIT.dark;
    return c === 0 ? OUTFIT.light : c === w - 1 ? OUTFIT.dark : OUTFIT.base;
  });
  paintToe(img, leg, OUTFIT.dark);
}

function paintHorns(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  const horn = fixed.horn;
  if (horn === undefined) return;
  const { x, y, w } = rig.head;
  for (const hx of [x + 2, x + w - 3]) {
    setPixel(img, hx, y - 1, horn.dark);
    setPixel(img, hx, y - 2, horn.base);
    setPixel(img, hx + 1, y - 3, horn.light); // ngọn cong về trước
  }
}

export function paintBloodBody(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  paintArmouredArm(img, rig.backArm, false, fixed.vein);
  paintGreave(img, rig.backLeg, false);
  paintGreave(img, rig.frontLeg, true);
  paintTorso(img, rig, (x, y, span, row) => {
    if (row === 0 || y === rig.hipY) return x === span.x0 ? TRIM.light : TRIM.base; // mép giáp, đai
    if (row === 3) return OUTFIT.dark; // đường ghép hai tấm giáp
    return x === span.x0 ? OUTFIT.light : x === span.x1 ? OUTFIT.dark : OUTFIT.base;
  });
  paintHead(img, rig, { eyes: fixed.eyes });
  if (fixed.vein !== undefined) {
    const { x, y, h } = rig.head;
    setPixel(img, x + 2, y + h - 1, fixed.vein); // vân đỏ chạy xuống cổ (sau tai)
    setPixel(img, x + 1, y + h - 2, fixed.vein);
  }
  paintHorns(img, rig, fixed);
  paintArmouredArm(img, rig.frontArm, true, fixed.vein);
}

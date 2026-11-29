// Lớp thân Nhân Tộc (ASSETS.md mục 4.7): võ phục vải mộc, tay áo xắn (lộ cẳng tay), quần ống rộng bó ở cổ chân,
// giày vải, đai vải thắt nút ngang hông là điểm nhận diện. Màu trang phục do bảng màu tộc quyết định (không cam, D-41).
import { setPixel, type PixelImage } from '../pixel-image';
import {
  OUTFIT,
  paintHead,
  paintLimb,
  paintToe,
  paintTorso,
  shadedTorso,
  SKIN,
  TRIM,
  type RaceFixedColors,
} from './paint-kit';
import type { LimbRig, Rig } from './rig';

function paintTrousers(img: PixelImage, leg: LimbRig, front: boolean): void {
  paintLimb(img, leg, (i, rows, c, w) => {
    if (i === rows - 1) return TRIM.dark; // giày vải
    if (i === rows - 2) return front ? TRIM.base : TRIM.dark; // xà cạp bó cổ chân
    if (!front) return OUTFIT.dark;
    return c === 0 ? OUTFIT.light : c === w - 1 ? OUTFIT.dark : OUTFIT.base;
  });
  paintToe(img, leg, TRIM.dark);
}

function paintArm(img: PixelImage, arm: LimbRig, front: boolean): void {
  paintLimb(img, arm, (i, rows, c) => {
    if (i < 2) return front ? (c === 0 ? OUTFIT.light : OUTFIT.base) : OUTFIT.dark; // tay áo xắn
    if (i === rows - 1) return front ? SKIN.light : SKIN.dark; // bàn tay
    return front ? (c === 0 ? SKIN.base : SKIN.dark) : SKIN.dark;
  });
}

function paintBelt(img: PixelImage, rig: Rig): void {
  const span = rig.torsoSpan(rig.hipY);
  if (span === undefined) return;
  for (let x = span.x0; x <= span.x1; x++) setPixel(img, x, rig.hipY, x === span.x0 ? TRIM.light : TRIM.base);
  const knot = span.x1 - 1;
  setPixel(img, knot, rig.hipY, TRIM.light); // nút thắt
  setPixel(img, knot, rig.hipY + 1, TRIM.dark); // hai dải đai rủ xuống
  setPixel(img, knot + 1, rig.hipY + 2, TRIM.dark);
  setPixel(img, knot - 1, rig.hipY + 1, TRIM.base);
}

function paintCollar(img: PixelImage, rig: Rig): void {
  const span = rig.torsoSpan(rig.torsoTop);
  if (span === undefined) return;
  // cổ áo chữ V: da lộ ở giữa, ve áo tối hai bên
  const cx = span.x1 - 3;
  setPixel(img, cx, rig.torsoTop, SKIN.base);
  setPixel(img, cx + 1, rig.torsoTop, SKIN.dark);
  setPixel(img, cx, rig.torsoTop + 1, SKIN.dark);
  setPixel(img, cx - 1, rig.torsoTop + 1, OUTFIT.dark);
  setPixel(img, cx + 1, rig.torsoTop + 1, OUTFIT.dark);
  setPixel(img, cx, rig.torsoTop + 2, OUTFIT.dark);
}

export function paintHumanBody(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  paintArm(img, rig.backArm, false);
  paintTrousers(img, rig.backLeg, false);
  paintTrousers(img, rig.frontLeg, true);
  paintTorso(img, rig, shadedTorso(OUTFIT));
  paintCollar(img, rig);
  paintHead(img, rig, { eyes: fixed.eyes });
  paintArm(img, rig.frontArm, true);
  paintBelt(img, rig);
}

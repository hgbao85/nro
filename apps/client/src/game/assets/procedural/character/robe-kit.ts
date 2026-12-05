// Vạt áo choàng tu sĩ của Linh Tộc (D-48, A-185): vạt xoè chữ A từ hông xuống, ôm theo vị trí hai chân, mép sau
// kéo đuôi và bay theo `rig.tail`; áo choàng nữ xẻ tà trước lộ chân trước (băng cổ chân, giày võ); tay áo lửng
// tới khuỷu với cổ tay áo loe (vẫn lộ cẳng tay và băng cổ tay, D-48 ý 4).
import { setPixel, type PixelImage } from '../pixel-image';
import { LEG_TOP } from './body-shape';
import type { LimbShape } from './limb-kit';
import { OUTFIT, TRIM } from './paint-kit';
import type { LegRig, Rig } from './rig';

/** Cột trong cùng được vẽ (chừa 1 cột cho viền, không chạm mép frame). */
const FRAME_MARGIN = 2;

export interface RobeOptions {
  readonly bottom: number; // hàng gấu áo (frame đứng)
  readonly train: number; // đuôi áo kéo ra sau ở các hàng cuối (pixel)
  readonly flare: number; // số hàng cho mỗi pixel xoè thêm
  readonly split: boolean; // hai vạt riêng ôm từng chân (vạt choàng nam) thay cho một vạt liền (áo choàng nữ)
  readonly slit: boolean; // xẻ tà trước: từ hàng thứ 2 của vạt, mép trước dừng sau chân đang ở phía trước
}

/** Cột của chân (giữa dải 3 pixel) ở hàng y, nội suy hông → gối → bàn chân. */
function legXAt(leg: LegRig, y: number): number {
  if (y <= leg.knee.y) {
    const t = (y - leg.hip.y) / Math.max(1, leg.knee.y - leg.hip.y);
    return Math.round(leg.hip.x + (leg.knee.x - leg.hip.x) * Math.max(0, t));
  }
  const t = (y - leg.knee.y) / Math.max(1, leg.foot.y - leg.knee.y);
  return Math.round(leg.knee.x + (leg.foot.x - leg.knee.x) * Math.min(1, t));
}

export function paintRobeSkirt(img: PixelImage, rig: Rig, o: RobeOptions): void {
  const hip = rig.torsoSpan(rig.hipY);
  if (hip === undefined) return;
  const top = LEG_TOP + rig.dy;
  const lowest = Math.max(rig.backLeg.foot.y, rig.frontLeg.foot.y);
  const bottom = Math.min(o.bottom, lowest - 1);
  for (let y = top; y <= bottom; y++) {
    const flare = Math.floor((y - top) / o.flare);
    const backX = legXAt(rig.backLeg, y);
    const frontX = legXAt(rig.frontLeg, y);
    const train = Math.max(0, o.train - (bottom - y));
    const trail = train > 0 ? train - rig.tail.dx : 0;
    const x0 = Math.max(FRAME_MARGIN, Math.min(hip.x0, backX - 1, frontX - 1) - flare - trail);
    const full = Math.max(hip.x1, frontX + 1, backX + 1) + flare;
    const x1 = o.slit && y > top ? Math.max(x0 + 2, Math.max(backX, frontX) - 3) : full;
    // vạt tách đôi: bỏ khoảng giữa hai chân từ hàng thứ 3 trở xuống (vẫn liền khi hai chân sát nhau)
    const gap0 = o.split && y > top + 1 ? Math.min(backX, frontX) + 2 : x1 + 1;
    const gap1 = o.split && y > top + 1 ? Math.max(backX, frontX) - 2 : x1;
    const mid = Math.floor((x0 + x1) / 2);
    for (let x = x0; x <= x1; x++) {
      if (x >= gap0 && x <= gap1) continue;
      let c = OUTFIT.base;
      if (y === bottom)
        c = TRIM.base; // viền gấu áo
      else if (x === x1 || x === gap0 - 1) c = OUTFIT.dark;
      else if (x === x0 || x < x0 + trail)
        c = OUTFIT.dark; // mép sau, đuôi áo
      else if (x === x1 - 1)
        c = TRIM.light; // nẹp vạt trước
      else if (!o.split && x === mid && y > top + 1) c = OUTFIT.dark; // nếp gấp
      setPixel(img, x, y, c);
    }
  }
}

/**
 * Cổ tay áo loe ở khuỷu (tay áo lửng `sleeve` tem): tem tay áo cuối tô màu viền và nhô thêm 1 pixel mỗi bên,
 * pixel loe phía ngoài rủ thêm 1 hàng (sắc độ tối của áo). Tay sau nằm sau thân nên chỉ dùng sắc độ tối.
 */
export function paintFlaredCuff(img: PixelImage, limb: LimbShape, sleeve: number, front: boolean): void {
  const cuff = limb.cells.filter((c) => c.step === sleeve - 1);
  for (const cell of cuff) {
    setPixel(img, cell.x, cell.y, front ? TRIM.base : TRIM.dark);
    for (const dx of [-1, 1] as const) {
      const x = cell.x + dx;
      if (limb.has(x, cell.y)) continue;
      setPixel(img, x, cell.y, front ? TRIM.light : TRIM.dark);
      if (!limb.has(x, cell.y + 1)) setPixel(img, x, cell.y + 1, OUTFIT.dark);
    }
  }
}

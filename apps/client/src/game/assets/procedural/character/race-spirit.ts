// Lớp thân Linh Tộc (ASSETS.md mục 4.7): dáng thanh mảnh, áo choàng dài nhiều lớp chạm gót, vạt áo bay nhẹ và trễ
// nhịp khi di chuyển; da bạc oải hương phát sáng nhẹ; rune ngọc lam trên trán và mu bàn tay/cẳng tay.
// Bóng đen phải khác hẳn Nhân Tộc ở 1× (mục 4.2): vạt áo xoè chữ A kéo đuôi ra sau gót, tay áo rộng rủ chuông ở cổ
// tay (cùng tóc dài phủ lưng tới eo ở mọi kiểu tóc, hair-spirit.ts).
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { HIP_Y, LEG_TOP } from './body-shape';
import { limbTip, OUTFIT, paintHead, paintLimb, paintTorso, SKIN, TRIM, type RaceFixedColors } from './paint-kit';
import { limbOffset, type LimbRig, type Rig } from './rig';

function paintSleeve(img: PixelImage, arm: LimbRig, front: boolean, rune: Rgba | undefined): void {
  paintLimb(img, arm, (i, rows, c) => {
    if (i === rows - 1) return front ? SKIN.light : SKIN.dark; // bàn tay
    if (i === rows - 2) return front && c === 1 && rune !== undefined ? rune : front ? SKIN.base : SKIN.dark; // cẳng tay
    if (i === rows - 3) return front ? TRIM.base : TRIM.dark; // cổ tay áo
    return front ? (c === 0 ? OUTFIT.light : OUTFIT.base) : OUTFIT.dark;
  });
  // tay áo rộng: vạt rủ hình chuông hai bên cẳng tay, rộng dần về phía cổ tay (tay sau nằm sau thân nên tối)
  const cuff = arm.y1 - 3;
  for (let k = 0; k < 4; k++) {
    const y = cuff - 3 + k;
    const off = limbOffset(arm, y - arm.y0);
    const reach = k < 2 ? 1 : 2;
    for (let d = 1; d <= reach; d++) {
      setPixel(img, arm.x + off - d, y, OUTFIT.dark);
      setPixel(img, arm.x + off + arm.w - 1 + d, y, front ? (d === reach ? TRIM.base : OUTFIT.base) : OUTFIT.dark);
    }
  }
}

/** Vạt áo choàng từ hông tới gót, xoè chữ A, ôm theo vị trí hai chân; đuôi áo kéo ra sau gót và bay theo `rig.tail`. */
function paintRobeSkirt(img: PixelImage, rig: Rig): void {
  const hip = rig.torsoSpan(rig.hipY);
  if (hip === undefined) return;
  const back = limbTip(rig.backLeg);
  const front = limbTip(rig.frontLeg);
  const bottom = Math.max(rig.backLeg.y1, rig.frontLeg.y1) - 1;
  const top = LEG_TOP + (rig.hipY - HIP_Y);
  for (let y = top; y <= bottom; y++) {
    const t = (y - top) / Math.max(1, bottom - top);
    const flare = Math.floor((y - top) / 2);
    const legX0 = Math.min(hip.x0, Math.round(rig.backLeg.x + (back.x - rig.backLeg.x) * t));
    const legX1 = Math.max(hip.x1, Math.round(rig.frontLeg.x + rig.frontLeg.w - 1 + (front.x - rig.frontLeg.x) * t));
    const train = Math.max(0, 3 - (bottom - y)); // đuôi áo dài dần về gấu: 1, 2, 3 pixel ở 3 hàng cuối
    const trail = train - (y >= bottom - 2 ? rig.tail.dx : 0);
    const x0 = legX0 - flare - trail;
    const x1 = legX1 + flare;
    for (let x = x0; x <= x1; x++) {
      // viền gấu áo; lớp áo trong lộ ở vạt trước; mép sau; đường nối hai lớp áo; nếp gấp giữa vạt
      let c = OUTFIT.base;
      if (y === bottom) c = TRIM.base;
      else if (x === x1 - 1) c = TRIM.light;
      else if (x === x0 || x < legX0 - flare) c = OUTFIT.dark;
      else if (y === top + 2) c = OUTFIT.dark;
      else if (x === Math.floor((x0 + x1) / 2) && y > top + 2) c = OUTFIT.dark;
      setPixel(img, x, y, c);
    }
  }
}

function paintSlipper(img: PixelImage, leg: LimbRig): void {
  const tip = limbTip(leg);
  for (let c = 0; c <= leg.w; c++) setPixel(img, tip.x + c, tip.y, c === leg.w ? TRIM.dark : TRIM.base);
}

export function paintSpiritBody(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  paintSleeve(img, rig.backArm, false, undefined);
  paintSlipper(img, rig.backLeg);
  paintSlipper(img, rig.frontLeg);
  paintRobeSkirt(img, rig);
  paintTorso(img, rig, (x, y, span, row) => {
    if (y === rig.hipY) return x === span.x0 ? TRIM.light : TRIM.base; // dải lụa thắt eo
    if (x === span.x1 - 1) return TRIM.light; // lớp áo trong
    if (row === 0) return x <= span.x0 + 1 ? OUTFIT.light : TRIM.base; // cổ áo cao
    if (row === 2) return OUTFIT.dark; // mép lớp khoác vai
    return x === span.x0 ? OUTFIT.light : x === span.x1 ? OUTFIT.dark : OUTFIT.base;
  });
  paintHead(img, rig, { eyes: fixed.eyes, glowSkin: true });
  if (fixed.rune !== undefined) {
    const { x, y, w } = rig.head;
    setPixel(img, x + w - 3, y + 2, fixed.rune); // rune trên trán
  }
  paintSleeve(img, rig.frontArm, true, fixed.rune);
}

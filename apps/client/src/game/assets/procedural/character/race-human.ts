// Lớp thân Nhân Tộc (D-48, ASSETS.md mục 4.7): võ phục cổ điển cộc tay, cổ áo vạt chéo, đai thắt nút buông 2 vạt,
// băng quấn cổ tay/cổ chân, quần võ, giày vải. Màu trang phục do bảng màu tộc quyết định (không cam, D-41).
import { paintHead } from './face';
import { GI_LEGS, paintArm, paintBelt, paintCrossCollar, paintCrotch, paintLeg } from './gi-kit';
import { celTorso, OUTFIT, paintTorso, type RaceFixedColors } from './paint-kit';
import type { Rig } from './rig';
import type { PixelImage } from '../pixel-image';

const GI_ARM = { sleeve: 2, wrap: true } as const;

export function paintHumanBody(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  paintArm(img, rig.backArm, false, GI_ARM);
  paintLeg(img, rig.backLeg, false, GI_LEGS);
  paintLeg(img, rig.frontLeg, true, GI_LEGS);
  paintCrotch(img, rig, OUTFIT);
  paintTorso(img, rig, celTorso(OUTFIT));
  paintCrossCollar(img, rig, rig.shape.female ? 1 : 2);
  paintBelt(img, rig);
  paintHead(img, rig, { eyes: fixed.eyes });
  paintArm(img, rig.frontArm, true, GI_ARM);
}

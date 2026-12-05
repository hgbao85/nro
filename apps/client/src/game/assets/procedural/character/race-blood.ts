// Lớp thân Huyết Tộc (D-48, ASSETS.md mục 4.7): vai rộng, thân chắc, đổ người về trước; da xám tro, vân đỏ trên cánh
// tay trần và cổ; mắt đỏ; hai sừng ngắn cong dày 2 pixel (QA M2: sừng mảnh khó nhận ra), cao tối đa 3 hàng trên đỉnh
// đầu. Võ phục sát nách viền đỏ thẫm, giáp xương + dây da CHỈ ở vai sau và ống tay sau (bất đối xứng). Không đuôi,
// không thiết bị đeo ở mắt, không giáp vai đối xứng kiểu "chiến binh vũ trụ" (LEGAL.md mục 4).
import { setPixel, type PixelImage } from '../pixel-image';
import { headCol, paintHead } from './face';
import { GI_LEGS, paintArm, paintBelt, paintCrossCollar, paintCrotch, paintLeg, type ArmStyle } from './gi-kit';
import { fromEnd, onShadowEdge } from './limb-kit';
import { celTorso, OUTFIT, paintTorso, TRIM, type RaceFixedColors } from './paint-kit';
import type { Rig } from './rig';

/** Số hàng sừng nhô trên đỉnh đầu (A-174). */
export const HORN_RISE = 3;

/** Hai sừng cong về trước: gốc rộng 2 pixel sẫm, thân sáng, ngọn nhọn 1 pixel chĩa về trước; sừng sau thấp hơn 1 hàng. */
export function paintHorns(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  const horn = fixed.horn;
  if (horn === undefined) return;
  const { x, y } = rig.head;
  const f = rig.shape.female;
  const one = (hx: number, rise: number): void => {
    setPixel(img, hx, y, horn.dark);
    setPixel(img, hx + 1, y, horn.dark);
    setPixel(img, hx, y - 1, horn.base);
    setPixel(img, hx + 1, y - 1, horn.light);
    setPixel(img, hx + 2, y - 1, horn.dark);
    if (rise >= 2) {
      setPixel(img, hx + 1, y - 2, horn.base);
      setPixel(img, hx + 2, y - 2, horn.light);
    }
    if (rise >= 3) setPixel(img, hx + 3, y - 3, horn.base);
  };
  one(x + headCol(1, f), HORN_RISE - 1); // sừng sau (xa), thấp hơn
  one(x + headCol(5, f), HORN_RISE); // sừng trước (gần)
}

/** Giáp vai sau: tấm da thuộc (sắc độ màu viền) đính 2 gai xương chĩa về sau, kèm dây da chéo ngực xuống hông trước. */
function paintPauldron(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  const horn = fixed.horn;
  const span = rig.torsoSpan(rig.torsoTop);
  if (horn === undefined || span === undefined) return;
  const x0 = span.x0 - 2;
  const y0 = rig.torsoTop - 2;
  // B/L = xương gốc/sáng; T/t = da thuộc gốc/tối
  const plate = ['L....', '.BL..', 'tTTt.', 'tTKTt', '.ttt.'] as const;
  plate.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      const col =
        ch === 'B'
          ? horn.base
          : ch === 'L'
            ? horn.light
            : ch === 'T'
              ? TRIM.base
              : ch === 't'
                ? TRIM.dark
                : ch === 'K'
                  ? horn.base
                  : undefined;
      if (col !== undefined) setPixel(img, x0 + c, y0 + r, col);
    }
  });
  for (let r = 3; r <= rig.beltY - rig.torsoTop; r++) {
    const s = rig.torsoSpan(rig.torsoTop + r);
    if (s !== undefined) setPixel(img, Math.min(s.x1 - 1, s.x0 + r), rig.torsoTop + r, TRIM.dark); // dây da
  }
}

function veinedArm(fixed: RaceFixedColors): ArmStyle {
  return {
    sleeve: 0,
    wrap: true,
    skin: (front, cell, limb) => {
      if (!front || fixed.vein === undefined || onShadowEdge(limb, cell.x, cell.y)) return undefined;
      const end = fromEnd(cell, limb);
      return cell.step === 1 || cell.step === 3 || end === 3 ? fixed.vein : undefined; // vân đỏ
    },
  };
}

export function paintBloodBody(img: PixelImage, rig: Rig, fixed: RaceFixedColors): void {
  const horn = fixed.horn;
  paintArm(img, rig.backArm, false, { sleeve: 2, wrap: true, ...(horn === undefined ? {} : { sleeveShades: horn }) });
  paintLeg(img, rig.backLeg, false, GI_LEGS);
  paintLeg(img, rig.frontLeg, true, GI_LEGS);
  paintCrotch(img, rig, OUTFIT);
  paintTorso(img, rig, celTorso(OUTFIT));
  paintCrossCollar(img, rig, 2);
  paintBelt(img, rig);
  paintPauldron(img, rig, fixed);
  paintHead(img, rig, { eyes: fixed.eyes });
  if (fixed.vein !== undefined) {
    const { x, y } = rig.head;
    setPixel(img, x + 2, y + 9, fixed.vein); // vân đỏ chạy xuống cổ (sau tai)
    setPixel(img, x + 1, y + 8, fixed.vein);
  }
  paintHorns(img, rig, fixed);
  paintArm(img, rig.frontArm, true, veinedArm(fixed));
}

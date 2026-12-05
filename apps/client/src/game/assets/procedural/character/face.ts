// Đầu chibi nhìn 3/4 sang phải (D-48, ASSETS.md mục 4.2): đầu 10×10 pixel art ở dáng nam; dáng nữ rộng 11 (nhân đôi
// cột giữa hai mắt nên mặt tròn hơn, mắt xa nhau hơn). Mắt anime 2×3 (hàng mi tối + mống mắt 2×2 có 1 pixel sáng),
// mày đậm xếch xuống phía sống mũi (nét quyết tâm), miệng ngắn. Bóng tóc mái đổ trên trán, gáy và cằm tối.
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { EYE_HIGHLIGHT, LINE_COLOR, SKIN } from './paint-kit';
import type { Rig } from './rig';

/** Cột của mẫu đầu nam được nhân đôi ở dáng nữ (giữa hai mắt). */
export const HEAD_STRETCH_COL = 6;

// S gốc, s tối, L sáng; '.' trống. Hàng 3 là bóng tóc mái trên trán; L ở hàng 8 là điểm sáng gò má (mắt không đè).
const HEAD_TEMPLATE = [
  '..SSSSSS..',
  '.SSSSSSSS.',
  'SSSSSSSSSS',
  'sssssssssS',
  'SSSSSSSSSS',
  'SSSSSSSSSS',
  'sSSSSSSSSS',
  'sSSSSSSSSS',
  '.sSSSSSSSL',
  '..ssSSSSS.',
] as const;

/** Cột x của mẫu nam → cột thật theo dáng (dáng nữ dịch các cột sau HEAD_STRETCH_COL sang phải 1). */
export function headCol(x: number, female: boolean): number {
  return female && x > HEAD_STRETCH_COL ? x + 1 : x;
}

/** Mẫu một hàng theo dáng: dáng nữ lặp ký tự ở HEAD_STRETCH_COL. */
export function stretchRow(row: string, female: boolean, originCol = 0): string {
  const i = HEAD_STRETCH_COL - originCol;
  if (!female || i < 0 || i >= row.length) return row;
  return row.slice(0, i + 1) + row.slice(i);
}

export interface FaceOptions {
  readonly eyes: Rgba;
  readonly glowSkin?: boolean; // da phát sáng nhẹ: mặt tô sắc độ sáng (Linh Tộc, A-170)
}

const skinOf = (ch: string, glow: boolean): Rgba | undefined => {
  if (ch === 'S') return glow ? SKIN.light : SKIN.base;
  if (ch === 's') return SKIN.dark;
  if (ch === 'L') return SKIN.light;
  return undefined;
};

/** Mắt 2×3 tại cột trái `x`, hàng trên `y`: hàng mi, rồi điểm sáng + mống mắt, rồi 2 pixel mống mắt. */
function paintEye(img: PixelImage, x: number, y: number, iris: Rgba): void {
  setPixel(img, x, y, LINE_COLOR);
  setPixel(img, x + 1, y, LINE_COLOR);
  setPixel(img, x, y + 1, EYE_HIGHLIGHT);
  setPixel(img, x + 1, y + 1, iris);
  setPixel(img, x, y + 2, iris);
  setPixel(img, x + 1, y + 2, iris);
}

export function paintHead(img: PixelImage, rig: Rig, opts: FaceOptions): void {
  const { x, y } = rig.head;
  const female = rig.shape.female;
  const glow = opts.glowSkin === true;
  HEAD_TEMPLATE.forEach((row, r) => {
    const line = stretchRow(row, female);
    for (let c = 0; c < line.length; c++) {
      const col = skinOf(line[c] ?? '.', glow && r >= 3 && r <= 7 && c >= 4);
      if (col !== undefined) setPixel(img, x + c, y + r, col);
    }
  });
  const at = (c: number, r: number, col: Rgba): void => setPixel(img, x + headCol(c, female), y + r, col);
  // tai sau mái tóc mai
  at(2, 6, SKIN.base);
  at(2, 7, SKIN.dark);
  // mắt: gần (cột 4–5) và xa (cột 7–8), hàng 6–8; dáng nữ thêm lông mi hất ở hai đuôi mắt
  paintEye(img, x + headCol(4, female), y + 6, opts.eyes);
  paintEye(img, x + headCol(7, female), y + 6, opts.eyes);
  if (female) {
    at(3, 6, LINE_COLOR);
    setPixel(img, x + headCol(8, female) + 1, y + 5, LINE_COLOR);
  }
  // mày đậm xếch chữ V: đuôi ngoài ở hàng 4, đầu trong (phía sống mũi, cột 5 và 7) hạ xuống hàng 5 sát mi
  if (!female) at(3, 4, LINE_COLOR);
  at(4, 4, LINE_COLOR);
  at(5, 5, LINE_COLOR);
  at(7, 5, LINE_COLOR);
  at(8, 4, LINE_COLOR);
  // miệng ngắn, mím
  at(6, 9, SKIN.dark);
  if (!female) at(7, 9, SKIN.dark);
}

// Công cụ vẽ tóc (lớp `hair_{n}_back` và `hair_{n}_front`, ASSETS.md mục 4.4; D-48): mũ tóc anime vẽ bằng mẫu
// ký tự neo theo đầu đã đặt tư thế (dáng nữ nhân đôi cột giữa như mặt, face.ts), cộng lọn/đuôi tóc, dải khăn,
// bím trễ nhịp theo `rig.tail`. Tóc không vượt quá 4 hàng trên đỉnh đầu (D-48) và luôn nằm trong frame.
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { stretchRow } from './face';
import { HAIR, TRIM, type RaceFixedColors } from './paint-kit';
import type { Rig } from './rig';

export type HairPainter = (img: PixelImage, rig: Rig, fixed: RaceFixedColors) => void;

/** Một kiểu tóc gồm phần sau thân và phần trước thân. */
export interface HairStyleArt {
  readonly back: HairPainter;
  readonly front: HairPainter;
}

/** Số hàng tối đa tóc được nhô lên trên đỉnh đầu (D-48). */
export const MAX_HAIR_RISE = 4;

/**
 * Mẫu tóc: `lines[r][c]` ứng với ô (cột đầu c − col, hàng đầu r − row) của mẫu đầu nam 10×10.
 * H/h/L = tóc gốc/tối/sáng; T/t/K = khăn hoặc dây buộc (màu viền) gốc/tối/sáng; C = pha lê; '.' = trống.
 */
export interface HairTemplate {
  readonly col: number;
  readonly row: number;
  readonly lines: readonly string[];
}

export const tpl = (col: number, row: number, lines: readonly string[]): HairTemplate => ({ col, row, lines });

function templateColor(ch: string, fixed: RaceFixedColors): Rgba | undefined {
  switch (ch) {
    case 'H':
      return HAIR.base;
    case 'h':
      return HAIR.dark;
    case 'L':
      return HAIR.light;
    case 'T':
      return TRIM.base;
    case 't':
      return TRIM.dark;
    case 'K':
      return TRIM.light;
    case 'C':
      return fixed.crystal ?? HAIR.light;
    default:
      return undefined;
  }
}

export function paintTemplate(img: PixelImage, rig: Rig, t: HairTemplate, fixed: RaceFixedColors): void {
  const { x, y } = rig.head;
  t.lines.forEach((raw, r) => {
    const line = stretchRow(raw, rig.shape.female, t.col);
    for (let c = 0; c < line.length; c++) {
      const col = templateColor(line[c] ?? '.', fixed);
      if (col !== undefined) setPixel(img, x + c - t.col, y + r - t.row, col);
    }
  });
}

export const both =
  (t: HairTemplate): HairPainter =>
  (img, rig, fixed) =>
    paintTemplate(img, rig, t, fixed);

export interface StrandOptions {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly width: number;
  readonly sweep?: number; // lệch thêm về sau ở ngọn (tóc vuốt ra sau)
  readonly wave?: readonly number[]; // lệch theo từng hàng (tóc gợn sóng)
  readonly taper?: boolean; // ngọn thon 1 pixel
  readonly follow?: number; // mức theo trễ nhịp (mặc định 1)
}

/** Lọn tóc rủ từ gốc (x, y) xuống; ngọn lệch theo trễ nhịp `rig.tail` (bay về sau, bay lên khi rơi). */
export function paintStrand(
  img: PixelImage,
  rig: Rig,
  o: StrandOptions,
  accent?: (k: number) => Rgba | undefined,
): void {
  const n = Math.max(1, o.length);
  const follow = o.follow ?? 1;
  const tdx = rig.tail.dx * follow - (o.sweep ?? 0);
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const x = o.x + Math.round(tdx * t) + (o.wave?.[k % o.wave.length] ?? 0);
    const y = o.y + k + Math.round(rig.tail.dy * follow * t);
    const width = o.taper === true && k === n - 1 ? Math.max(1, o.width - 1) : o.width;
    for (let c = 0; c < width; c++) {
      let col = c === 0 ? HAIR.dark : c === 1 && width > 2 && k % 3 === 1 ? HAIR.light : HAIR.base;
      if (k === n - 1) col = HAIR.dark;
      setPixel(img, x + c, y, col);
    }
    const extra = accent?.(k);
    if (extra !== undefined) setPixel(img, x + width - 1, y, extra);
  }
}

/** Màu 3 sắc độ cho đuôi/dải vải. */
export interface TailColors {
  readonly base: Rgba;
  readonly dark: Rgba;
  readonly light: Rgba;
}

/**
 * Đuôi ngang (đuôi ngựa buộc cao, dải khăn): dải dày `thick` hàng đi từ gốc (x, y) ra sau `length` pixel, rủ dần theo
 * `droop` và bay theo `rig.tail` (chạy: kéo dài ra sau; rơi: hất lên). Hàng trên sáng/gốc, hàng dưới tối.
 */
export function paintTail(
  img: PixelImage,
  rig: Rig,
  x: number,
  y: number,
  length: number,
  droop: readonly number[],
  color: TailColors,
  thick = 2,
): void {
  const lift = rig.tail.dy < 0 ? Math.max(-2, rig.tail.dy) : 0;
  const extra = Math.max(0, Math.min(2, -rig.tail.dx - 1));
  const n = length + extra;
  for (let k = 0; k < n; k++) {
    const t = (k + 1) / n;
    const base = droop[Math.min(k, droop.length - 1)] ?? 0;
    const dropped = Math.round(base * (1 - extra / (length + 2))) + Math.round(lift * t);
    const tip = k === n - 1;
    const rows = tip ? Math.max(1, thick - 1) : thick;
    for (let c = 0; c < rows; c++) {
      const col = c === 0 ? (k === 0 ? color.light : color.base) : color.dark;
      setPixel(img, x - k, y + dropped + c, col);
    }
  }
}

/** Bím tóc rộng 2 pixel, các đốt xen kẽ sáng/tối. */
export function paintBraid(img: PixelImage, rig: Rig, x: number, y: number, length: number, follow = 1): void {
  for (let k = 0; k < length; k++) {
    const t = k / length;
    const bx = x + Math.round(rig.tail.dx * t * follow);
    const by = y + k + Math.round(rig.tail.dy * t * follow);
    const odd = k % 2 === 1;
    setPixel(img, bx, by, odd ? HAIR.dark : HAIR.base);
    setPixel(img, bx + 1, by, odd ? HAIR.base : HAIR.light);
  }
  const tip = rig.tail.dx * follow;
  setPixel(img, x + Math.round(tip), y + length + Math.round(rig.tail.dy * follow), HAIR.dark); // đuôi bím
}

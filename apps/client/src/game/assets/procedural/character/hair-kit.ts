// Công cụ vẽ tóc (lớp `hair_{n}_back` và `hair_{n}_front`, ASSETS.md mục 4.4): mũ tóc ôm đầu, lọn/đuôi tóc rủ có
// trễ nhịp theo `rig.tail`, bím, búi. Toạ độ tính theo đầu đã đặt tư thế nên tóc ôm theo tỉ lệ đầu của từng dáng.
import { setPixel, type PixelImage, type Rgba } from '../pixel-image';
import { HAIR } from './paint-kit';
import type { RaceFixedColors } from './paint-kit';
import type { Rig } from './rig';

export type HairPainter = (img: PixelImage, rig: Rig, fixed: RaceFixedColors) => void;

/** Một kiểu tóc gồm phần sau thân và phần trước thân. */
export interface HairStyleArt {
  readonly back: HairPainter;
  readonly front: HairPainter;
}

export interface CapOptions {
  readonly top: boolean; // hàng phía trên đỉnh đầu (y0 − 1)
  readonly topInset?: number; // thu hẹp hàng trên (chừa chỗ cho sừng)
  readonly rows?: number; // số hàng phủ đỉnh đầu (mặc định 2)
  readonly backDepth: number; // số hàng tóc gáy dưới mũ
  readonly fringe: 'none' | 'short' | 'messy';
}

/** Mũ tóc: không bao giờ vượt quá hàng y0 − 1 (không có chỏm dựng ngược). */
export function paintCap(img: PixelImage, rig: Rig, o: CapOptions): void {
  const { x, y, w } = rig.head;
  const x1 = x + w - 1;
  const rows = o.rows ?? 2;
  if (o.top) {
    const inset = 1 + (o.topInset ?? 0);
    for (let xx = x + inset; xx <= x1 - inset; xx++) setPixel(img, xx, y - 1, xx < x + w / 2 ? HAIR.light : HAIR.base);
  }
  for (let r = 0; r < rows; r++) {
    for (let xx = x; xx <= x1; xx++) {
      const hairline = r === rows - 1 && xx >= x + 4; // chân tóc tối phân cách với da
      setPixel(img, xx, y + r, r === 0 && xx < x + 3 ? HAIR.light : hairline ? HAIR.dark : HAIR.base);
    }
  }
  for (let r = 0; r < o.backDepth; r++) {
    const yy = y + rows + r;
    const last = r === o.backDepth - 1;
    setPixel(img, x, yy, last ? HAIR.dark : HAIR.base);
    setPixel(img, x + 1, yy, last ? HAIR.dark : r === 0 ? HAIR.base : HAIR.dark);
  }
  if (o.fringe === 'short') {
    setPixel(img, x1, y + rows, HAIR.base);
    setPixel(img, x1 - 1, y + rows, HAIR.dark);
  }
  if (o.fringe === 'messy') {
    // lọn rủ xuống trán và tai, mép trên vẫn phẳng
    for (const [dx, len] of [
      [0, 2],
      [-1, 1],
      [-3, 2],
    ] as const) {
      for (let k = 0; k < len; k++) setPixel(img, x1 + dx, y + rows + k, k === len - 1 ? HAIR.dark : HAIR.base);
    }
    for (let k = 0; k < 3; k++) setPixel(img, x + 2, y + rows + k, k === 2 ? HAIR.dark : HAIR.base);
    setPixel(img, x + 3, y + rows, HAIR.base);
  }
}

export interface StrandOptions {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  readonly width: number;
  readonly sweep?: number; // lệch thêm về sau ở ngọn (tóc vuốt ra sau)
  readonly wave?: readonly number[]; // lệch theo từng hàng (tóc gợn sóng)
  readonly taper?: boolean; // ngọn thon 1 pixel
}

/** Lọn tóc rủ từ gốc (x, y) xuống; ngọn lệch theo trễ nhịp `rig.tail` (bay về sau, bay lên khi rơi). */
export function paintStrand(
  img: PixelImage,
  rig: Rig,
  o: StrandOptions,
  accent?: (k: number) => Rgba | undefined,
): void {
  const n = Math.max(1, o.length);
  const tdx = rig.tail.dx - (o.sweep ?? 0);
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const x = o.x + Math.round(tdx * t) + (o.wave?.[k % o.wave.length] ?? 0);
    const y = o.y + k + Math.round(rig.tail.dy * t);
    const width = o.taper === true && k === n - 1 ? Math.max(1, o.width - 1) : o.width;
    for (let c = 0; c < width; c++) {
      let col = c === 0 ? HAIR.dark : c === width - 1 && width > 2 ? HAIR.light : HAIR.base;
      if (k === n - 1) col = HAIR.dark;
      setPixel(img, x + c, y, col);
    }
    const extra = accent?.(k);
    if (extra !== undefined) setPixel(img, x + width - 1, y, extra);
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

/** Búi tròn: sáng trên-trái, tối dưới-phải. */
export function paintBun(img: PixelImage, cx: number, cy: number, r: number): void {
  for (let yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy++) {
    for (let xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy > r * r) continue;
      setPixel(img, xx, yy, dx + dy < -r / 2 ? HAIR.light : dx + dy > r / 2 ? HAIR.dark : HAIR.base);
    }
  }
}

// Ảnh RGBA trong bộ nhớ, thuần TS (không DOM, không Phaser): bộ sinh texture vẽ vào đây, test chạy trong node.
// Màu là số 32 bit không dấu dạng 0xRRGGBBAA.

export interface PixelImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

/** Màu RGBA đóng gói 0xRRGGBBAA (không dấu). */
export type Rgba = number;

export const TRANSPARENT: Rgba = 0;

export function createImage(width: number, height: number): PixelImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function inBounds(img: PixelImage, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < img.width && y < img.height;
}

export function getPixel(img: PixelImage, x: number, y: number): Rgba {
  if (!inBounds(img, x, y)) return TRANSPARENT;
  const i = (y * img.width + x) * 4;
  const d = img.data;
  return ((d[i] ?? 0) * 0x1000000 + ((d[i + 1] ?? 0) << 16) + ((d[i + 2] ?? 0) << 8) + (d[i + 3] ?? 0)) >>> 0;
}

export function alphaAt(img: PixelImage, x: number, y: number): number {
  if (!inBounds(img, x, y)) return 0;
  return img.data[(y * img.width + x) * 4 + 3] ?? 0;
}

/** Ghi một pixel (bỏ qua toạ độ ngoài ảnh). */
export function setPixel(img: PixelImage, x: number, y: number, color: Rgba): void {
  if (!inBounds(img, x, y)) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = (color >>> 24) & 0xff;
  img.data[i + 1] = (color >>> 16) & 0xff;
  img.data[i + 2] = (color >>> 8) & 0xff;
  img.data[i + 3] = color & 0xff;
}

export function fillRect(img: PixelImage, x: number, y: number, w: number, h: number, color: Rgba): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPixel(img, xx, yy, color);
  }
}

/** Đường ngang từ x0 tới x1 (gồm cả hai đầu). */
export function hline(img: PixelImage, x0: number, x1: number, y: number, color: Rgba): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) setPixel(img, x, y, color);
}

/** Đường dọc từ y0 tới y1 (gồm cả hai đầu). */
export function vline(img: PixelImage, x: number, y0: number, y1: number, color: Rgba): void {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) setPixel(img, x, y, color);
}

/** Chép mọi pixel có alpha > 0 của `src` lên `dst` tại (dx, dy) — ghép lớp, không trộn màu. */
export function blit(dst: PixelImage, src: PixelImage, dx: number, dy: number): void {
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const c = getPixel(src, x, y);
      if ((c & 0xff) !== 0) setPixel(dst, dx + x, dy + y, c);
    }
  }
}

/** Chép nguyên vùng (kể cả pixel trong suốt). */
export function copyRect(
  dst: PixelImage,
  src: PixelImage,
  sx: number,
  sy: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
): void {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) setPixel(dst, dx + x, dy + y, getPixel(src, sx + x, sy + y));
  }
}

export function cropImage(src: PixelImage, x: number, y: number, w: number, h: number): PixelImage {
  const out = createImage(w, h);
  copyRect(out, src, x, y, w, h, 0, 0);
  return out;
}

/** Phóng to nguyên lần bằng nearest-neighbour. */
export function scaleNearest(src: PixelImage, factor: number): PixelImage {
  const out = createImage(src.width * factor, src.height * factor);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      setPixel(out, x, y, getPixel(src, Math.floor(x / factor), Math.floor(y / factor)));
    }
  }
  return out;
}

/** Lật ngang (ảnh mới). */
export function mirrorX(src: PixelImage): PixelImage {
  const out = createImage(src.width, src.height);
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) setPixel(out, src.width - 1 - x, y, getPixel(src, x, y));
  }
  return out;
}

/** Tập màu (RGBA) của các pixel không trong suốt. */
export function colorSet(img: PixelImage): Set<Rgba> {
  const set = new Set<Rgba>();
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const c = getPixel(img, x, y);
      if ((c & 0xff) !== 0) set.add(c);
    }
  }
  return set;
}

export function cloneImage(src: PixelImage): PixelImage {
  return { width: src.width, height: src.height, data: new Uint8ClampedArray(src.data) };
}

/** Hai ảnh cùng kích thước và cùng từng byte. */
export function samePixels(a: PixelImage, b: PixelImage): boolean {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
}

/** Băm FNV-1a 32 bit của kích thước + byte ảnh (so sánh nhanh nhiều ảnh). */
export function pixelHash(img: PixelImage): string {
  let h = 0x811c9dc5;
  h = Math.imul(h ^ img.width, 0x01000193);
  h = Math.imul(h ^ img.height, 0x01000193);
  for (let i = 0; i < img.data.length; i++) h = Math.imul(h ^ (img.data[i] ?? 0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

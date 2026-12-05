// Viền ngoài 1 pixel art (ASSETS.md mục 4.6): mọi pixel trong suốt kề cạnh (4 hướng) một pixel đặc trong cùng
// vùng frame được tô màu viền. Vùng frame giữ viền không lấn sang frame bên cạnh. Nhân vật dùng viền chọn lọc
// (D-48): màu viền tính theo pixel kề, lấy màu tối nhất khi kề nhiều vật liệu.
import { lumaOf } from './color';
import { alphaAt, getPixel, setPixel, type PixelImage, type Rgba } from './pixel-image';

export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function addOutline(img: PixelImage, color: Rgba, region?: Region): void {
  const r = region ?? { x: 0, y: 0, width: img.width, height: img.height };
  const solid = new Uint8Array(r.width * r.height);
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) solid[y * r.width + x] = alphaAt(img, r.x + x, r.y + y) > 0 ? 1 : 0;
  }
  const at = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < r.width && y < r.height && solid[y * r.width + x] === 1;
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (at(x, y)) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) setPixel(img, r.x + x, r.y + y, color);
    }
  }
}

/** Viền chọn lọc: màu viền của pixel trong suốt = `pick(màu pixel kề)`, tối nhất trong các pixel kề (4 hướng). */
export function addSelectiveOutline(img: PixelImage, region: Region, pick: (neighbour: Rgba) => Rgba): void {
  const r = region;
  const src = new Uint32Array(r.width * r.height);
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      const c = getPixel(img, r.x + x, r.y + y);
      src[y * r.width + x] = (c & 0xff) > 0 ? c : 0;
    }
  }
  const at = (x: number, y: number): Rgba =>
    x >= 0 && y >= 0 && x < r.width && y < r.height ? (src[y * r.width + x] ?? 0) : 0;
  for (let y = 0; y < r.height; y++) {
    for (let x = 0; x < r.width; x++) {
      if (at(x, y) !== 0) continue;
      let best: Rgba | undefined;
      for (const n of [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)]) {
        if (n === 0) continue;
        const c = pick(n);
        if (best === undefined || lumaOf(c) < lumaOf(best)) best = c;
      }
      if (best !== undefined) setPixel(img, r.x + x, r.y + y, best);
    }
  }
}

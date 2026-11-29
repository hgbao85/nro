// Viền ngoài 1 pixel art (ASSETS.md mục 4.6): mọi pixel trong suốt kề cạnh (4 hướng) một pixel đặc trong cùng
// vùng frame được tô màu viền. Vùng frame giữ viền không lấn sang frame bên cạnh.
import { alphaAt, setPixel, type PixelImage, type Rgba } from './pixel-image';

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

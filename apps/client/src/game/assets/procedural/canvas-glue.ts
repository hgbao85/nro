// Cầu nối mỏng PixelImage → canvas trình duyệt (DOM, không Phaser). Dùng `createImageData` của context để không
// phụ thuộc constructor `ImageData` toàn cục.
import type { PixelImage } from './pixel-image';

/** Tối thiểu của CanvasRenderingContext2D mà bộ vẽ cần (dễ giả lập trong test node). */
export interface PixelContext {
  createImageData(width: number, height: number): ImageData;
  putImageData(data: ImageData, dx: number, dy: number): void;
}

/** Ghi toàn bộ ảnh (kể cả pixel trong suốt) lên context tại (dx, dy). */
export function putPixelImage(ctx: PixelContext, img: PixelImage, dx = 0, dy = 0): void {
  const data = ctx.createImageData(img.width, img.height);
  data.data.set(img.data);
  ctx.putImageData(data, dx, dy);
}

/** Canvas mới cùng kích thước ảnh (chỉ chạy trong trình duyệt). */
export function pixelImageToCanvas(img: PixelImage): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Trình duyệt không hỗ trợ canvas 2D');
  putPixelImage(ctx, img);
  return canvas;
}

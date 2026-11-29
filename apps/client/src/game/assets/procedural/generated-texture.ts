// Kết quả của một bộ sinh: ảnh RGBA + frame có tên + animation, đủ để lớp Phaser đăng ký mà không cần biết
// texture được vẽ thế nào (atlas thật về sau cung cấp cùng dữ liệu).
import type { PixelImage } from './pixel-image';

export interface FrameRect {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AnimSpec {
  readonly key: string;
  readonly frames: readonly string[];
  readonly frameRate: number;
  readonly repeat: number; // -1 = lặp; 0 = phát một lần, giữ frame cuối
}

export interface GeneratedTexture {
  readonly image: PixelImage;
  /** Frame có tên; rỗng = chỉ dùng frame gốc (toàn ảnh), ví dụ tileset, nền, decor. */
  readonly frames: readonly FrameRect[];
  readonly anims: readonly AnimSpec[];
}

/** Lưới frame một hàng hoặc nhiều hàng, khoảng cách `gap` px trong suốt giữa các frame. */
export function frameGridRect(
  name: string,
  col: number,
  row: number,
  width: number,
  height: number,
  gap: number,
): FrameRect {
  return { name, x: col * (width + gap), y: row * (height + gap), width, height };
}

export function gridSpan(count: number, size: number, gap: number): number {
  return count * size + (count - 1) * gap;
}

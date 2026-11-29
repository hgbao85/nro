// Phần thuần của hình nền ngoài game (MASTER_SPEC.md Phần 3, AS-003, A-188): sinh hai lớp parallax của dawn_village
// bằng CHÍNH bộ sinh procedural của game, và kiểm dữ liệu nhận từ Web Worker. Không dùng DOM nên chạy được cả trong
// worker lẫn test node.
import { renderParallax, type MapTheme, type ParallaxLayer, type PixelImage } from '../../game/assets/procedural';

export const BACKDROP_THEME: MapTheme = 'village'; // bgTheme của dawn_village (ASSETS.md mục 4.9)

export type BackdropLayers = Readonly<Record<ParallaxLayer, PixelImage>>;

export function renderBackdropLayers(): BackdropLayers {
  return { far: renderParallax(BACKDROP_THEME, 'far'), near: renderParallax(BACKDROP_THEME, 'near') };
}

function isPixelImage(value: unknown): value is PixelImage {
  if (typeof value !== 'object' || value === null) return false;
  const { width, height, data } = value as Record<string, unknown>;
  return (
    typeof width === 'number' &&
    typeof height === 'number' &&
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width > 0 &&
    height > 0 &&
    data instanceof Uint8ClampedArray &&
    data.length === width * height * 4
  );
}

/** Tin nhắn từ worker đúng dạng hai lớp ảnh RGBA hợp lệ. */
export function isBackdropLayers(value: unknown): value is BackdropLayers {
  if (typeof value !== 'object' || value === null) return false;
  const { far, near } = value as Record<string, unknown>;
  return isPixelImage(far) && isPixelImage(near);
}

/** Buffer của hai lớp để chuyển quyền sở hữu (transfer) thay cho sao chép khi gửi từ worker. */
export function transferableBuffers(layers: BackdropLayers): ArrayBuffer[] {
  return [layers.far.data.buffer, layers.near.data.buffer].filter((b): b is ArrayBuffer => b instanceof ArrayBuffer);
}

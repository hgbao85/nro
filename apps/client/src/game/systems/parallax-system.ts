// Bố cục 2 lớp parallax theo khung camera, hàm thuần (ASSETS.md mục 4.9, ARCHITECTURE.md mục 6.4 bước 4, A-220).
// Hai TileSprite cố định theo màn hình (`scrollFactor 0`); mọi số đo là px thế giới, toạ độ y tính từ mép trên khung
// nhìn. `below` = khoảng từ đáy khung nhìn tới đáy map (0 khi camera chạm đáy map).
// - Lớp xa (0.15) luôn phủ kín khung nhìn, không lặp theo chiều dọc: `tileY ∈ [0, farHeight − far.h]`. Khung nhìn cao
//   hơn ảnh lớp xa (vd. màn 4K ở DPR 1 khi zoom chạm trần 3) thì lớp xa neo đáy tại y = `skyFillH` và phần
//   [0, skyFillH) được tô bằng màu dải trên cùng của lớp xa (không hở mép, NT1-18).
// - Lớp gần (0.45) neo đáy: chạm đáy map thì đáy lớp gần trùng đáy khung nhìn, camera đi lên thì lớp gần trôi xuống.
import type { CameraFrame } from './camera-system';

export const PARALLAX_FAR_FACTOR = 0.15;
export const PARALLAX_NEAR_FACTOR = 0.45;
/** Chiều cao hiển thị (px thế giới) của `bg_*_far` (384×320 × ART_SCALE) và `bg_*_near` (384×160 × ART_SCALE). */
export const PARALLAX_FAR_HEIGHT = 640;
export const PARALLAX_NEAR_HEIGHT = 320;

export interface ParallaxLayout {
  /** TileSprite lớp xa: đặt tại (0, skyFillH), kích thước w × h; tileX/tileY là vị trí cuộn của texture (px thế giới). */
  far: { tileX: number; tileY: number; w: number; h: number };
  /** TileSprite lớp gần: đặt tại (0, y), kích thước w × h; chỉ cuộn ngang. */
  near: { tileX: number; y: number; w: number; h: number };
  /** Chiều cao dải trời tô màu phía trên lớp xa; 0 khi lớp xa đủ cao. */
  skyFillH: number;
}

export function parallaxLayout(
  cam: CameraFrame,
  mapH: number,
  farHeight: number = PARALLAX_FAR_HEIGHT,
  nearHeight: number = PARALLAX_NEAR_HEIGHT,
): ParallaxLayout {
  const { scrollX, scrollY, viewW, viewH } = cam;
  const below = mapH - viewH - scrollY;
  const farSlack = Math.max(0, farHeight - viewH);
  const farTileY = Math.min(Math.max(farHeight - viewH - below * PARALLAX_FAR_FACTOR, 0), farSlack);
  const skyFillH = Math.max(0, viewH - farHeight);
  return {
    far: { tileX: Math.round(scrollX * PARALLAX_FAR_FACTOR), tileY: farTileY, w: viewW, h: viewH - skyFillH },
    near: {
      tileX: Math.round(scrollX * PARALLAX_NEAR_FACTOR),
      y: viewH - nearHeight + below * PARALLAX_NEAR_FACTOR,
      w: viewW,
      h: nearHeight,
    },
    skyFillH,
  };
}

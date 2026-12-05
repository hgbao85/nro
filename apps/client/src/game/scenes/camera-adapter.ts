// Chuyển khung camera thuần (origin (0, 0): scroll = góc trên trái khung nhìn, C6.1) sang camera Phaser. Camera Phaser
// giữ origin mặc định 0.5 vì culling của tilemap tính theo `worldView` (chỉ đúng với origin 0.5 khi zoom ≠ 1);
// đổi scroll tương ứng để hình hiện ra y hệt camera origin (0, 0).
import type { Vec2 } from '../bridge/game-events';
import type { CameraFrame } from '../systems/camera-system';

/** scroll của camera Phaser (origin 0.5) cho cùng khung nhìn với `frame` trên canvas `canvasW × canvasH`. */
export function phaserScrollFor(frame: CameraFrame, canvasW: number, canvasH: number): Vec2 {
  const k = 1 - 1 / frame.zoom;
  return { x: frame.scrollX - (canvasW / 2) * k, y: frame.scrollY - (canvasH / 2) * k };
}

/**
 * Vị trí (toạ độ thế giới) của object `scrollFactor 0` hiện ở góc trên trái canvas, với camera origin 0.5 và zoom `zoom`.
 * Object cố định theo màn hình đặt tại `origin + (x, y)` thì hiện ở `(x, y) × zoom` pixel canvas.
 */
export function fixedOriginFor(canvasW: number, canvasH: number, zoom: number): Vec2 {
  const k = 1 - 1 / zoom;
  return { x: (canvasW / 2) * k, y: (canvasH / 2) * k };
}

/** Điểm thế giới `p` hiện ở pixel canvas nào (camera origin 0.5, scroll `scroll`, scrollFactor 1). */
export function projectToCanvas(p: Vec2, scroll: Vec2, zoom: number, canvasW: number, canvasH: number): Vec2 {
  return {
    x: zoom * (p.x - scroll.x - canvasW / 2) + canvasW / 2,
    y: zoom * (p.y - scroll.y - canvasH / 2) + canvasH / 2,
  };
}

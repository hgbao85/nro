// Camera của WorldScene, hàm thuần (MASTER_SPEC Phần 5.3, ARCHITECTURE.md mục 6.4 bước 4, A-219, A-220).
// Camera origin (0, 0): `scrollX/scrollY` là góc trên trái khung nhìn trong toạ độ thế giới. Không dùng
// `startFollow`/`setBounds` của Phaser để parallax đọc đúng scroll của cùng frame.
// - Zoom CSS = max(clamp(cssH / 640, 1, 3), cssW / mapW, cssH / mapH): sàn "phủ kín" chỉ có tác dụng ở màn siêu rộng
//   hoặc map nhỏ hơn khung nhìn, nên không bao giờ lộ vùng ngoài map. Zoom của camera Phaser = zoom CSS × DPR.
// - Follow có deadzone ở giữa khung nhìn (10 % rộng × 20 % cao), kẹp trong map, làm tròn scroll theo pixel thiết bị.
import { PLAYER_HITBOX_H } from '@dw/shared';
import type { Vec2 } from '../bridge/game-events';
import type { ViewportSize } from '../game-types';

export const CAMERA_BASE_VIEW_HEIGHT = 640;
export const CAMERA_ZOOM_MIN = 1;
export const CAMERA_ZOOM_MAX = 3;
export const CAMERA_DEADZONE_FRACTION_X = 0.1;
export const CAMERA_DEADZONE_FRACTION_Y = 0.2;
/** Camera nhìn vào giữa thân nhân vật thay vì chân (gốc vật lý là giữa đáy chân). */
export const CAMERA_FOCUS_OFFSET_Y = PLAYER_HITBOX_H / 2;

export interface CameraFrame {
  /** Góc trên trái khung nhìn, px thế giới (đã làm tròn theo pixel thiết bị). */
  scrollX: number;
  scrollY: number;
  /** Kích thước khung nhìn, px thế giới. */
  viewW: number;
  viewH: number;
  /** Zoom của camera Phaser = zoom CSS × DPR. */
  zoom: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

/** Zoom theo chiều cao viewport CSS: clamp(cssH / 640, 1, 3) (MASTER_SPEC Phần 5.3). */
export function zoomFactor(cssHeight: number): number {
  return clamp(cssHeight / CAMERA_BASE_VIEW_HEIGHT, CAMERA_ZOOM_MIN, CAMERA_ZOOM_MAX);
}

/** Zoom CSS có sàn phủ kín map (A-219). */
export function coverZoomFactor(vp: ViewportSize, mapW: number, mapH: number): number {
  return Math.max(zoomFactor(vp.cssHeight), vp.cssWidth / mapW, vp.cssHeight / mapH);
}

/** Zoom của camera Phaser (canvas vẽ theo pixel thiết bị). */
export function totalZoom(vp: ViewportSize, mapW: number, mapH: number): number {
  return coverZoomFactor(vp, mapW, mapH) * vp.dpr;
}

/** Kẹp `scroll` trong [0, max] rồi làm tròn theo pixel thiết bị mà không vượt ra ngoài map. */
function snapScroll(scroll: number, max: number, zoom: number): number {
  const clamped = clamp(scroll, 0, max);
  let snapped = Math.round(clamped * zoom) / zoom;
  if (snapped > max) snapped = Math.floor(max * zoom) / zoom;
  return clamp(snapped, 0, max); // chỉ khác bản làm tròn ở mức sai số dấu phẩy động
}

/** Đẩy tâm camera theo deadzone: `focus` ra ngoài nửa deadzone thì tâm bám theo, còn lại giữ nguyên. */
function followAxis(center: number, focus: number, halfDeadzone: number): number {
  if (focus < center - halfDeadzone) return focus + halfDeadzone;
  if (focus > center + halfDeadzone) return focus - halfDeadzone;
  return center;
}

/**
 * Khung camera của frame này. `focus` = vị trí vẽ của nhân vật mình (chân). `prev === null` (vào map, đặt lại
 * viewport) thì đặt tâm ngay vào nhân vật; còn lại giữ tâm cũ trong deadzone (kể cả khi kích thước khung nhìn đổi).
 */
export function followCamera(
  prev: CameraFrame | null,
  focus: Vec2,
  vp: ViewportSize,
  mapW: number,
  mapH: number,
): CameraFrame {
  const cssZoom = coverZoomFactor(vp, mapW, mapH);
  const zoom = cssZoom * vp.dpr;
  const viewW = vp.cssWidth / cssZoom;
  const viewH = vp.cssHeight / cssZoom;
  const fx = focus.x;
  const fy = focus.y - CAMERA_FOCUS_OFFSET_Y;
  let cx = fx;
  let cy = fy;
  if (prev !== null) {
    cx = followAxis(prev.scrollX + prev.viewW / 2, fx, (viewW * CAMERA_DEADZONE_FRACTION_X) / 2);
    cy = followAxis(prev.scrollY + prev.viewH / 2, fy, (viewH * CAMERA_DEADZONE_FRACTION_Y) / 2);
  }
  return {
    scrollX: snapScroll(cx - viewW / 2, Math.max(0, mapW - viewW), zoom),
    scrollY: snapScroll(cy - viewH / 2, Math.max(0, mapH - viewH), zoom),
    viewW,
    viewH,
    zoom,
  };
}

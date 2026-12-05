// Toán joystick ảo (P1-48, MASTER_SPEC Phần 18, A-227). Chỉ dùng thành phần ngang: t = |dx| / bán kính (kẹp 1);
// t < 0,15 đứng yên, 0,15 ≤ t < 0,5 đi bộ (WALK), t ≥ 0,5 chạy. Kéo dọc không có tác dụng ở GĐ1 (UP/DOWN dự trữ).
import { Buttons } from '@dw/shared';
import type { Vec2 } from '../game/bridge/game-events';

/** Bán kính hành trình của núm (CSS px). */
export const JOYSTICK_RADIUS_PX = 56;
export const JOYSTICK_DEAD_ZONE = 0.15;
export const JOYSTICK_WALK_THRESHOLD = 0.5;

/** Bit nút theo độ lệch ngang `dx` (CSS px) của điểm chạm so với tâm joystick. */
export function joystickButtons(dx: number, radius: number = JOYSTICK_RADIUS_PX): number {
  const t = Math.min(Math.abs(dx) / radius, 1);
  if (!(t >= JOYSTICK_DEAD_ZONE)) return 0; // gồm cả NaN
  const dir = dx < 0 ? Buttons.LEFT : Buttons.RIGHT;
  return t < JOYSTICK_WALK_THRESHOLD ? dir | Buttons.WALK : dir;
}

/** Vị trí núm (so với tâm) kẹp trong vòng tròn bán kính `radius`. */
export function clampKnob(dx: number, dy: number, radius: number = JOYSTICK_RADIUS_PX): Vec2 {
  const len = Math.hypot(dx, dy);
  if (len <= radius) return { x: dx, y: dy };
  const k = radius / len;
  return { x: dx * k, y: dy * k };
}

// Trạng thái vật lý của một nhân vật (server: `PlayerEntity.phys`, client: trạng thái dự đoán).
// `x, y, vx, vy, grounded, facingLeft` đi trên dây qua snapshot `self` (PROTOCOL.md mục 6.1);
// `coyoteTicks`, `jumpBufferTicks`, `jumpHeld` là bộ đếm nội bộ, client lấy lại từ history khi reconcile (mục 7.6).

import { COYOTE_TICKS, PLAYER_HITBOX_H } from '../constants';
import type { Facing } from '../protocol/payloads';
import type { CollisionGrid } from './collision-grid';
import { sweepY } from './tile-sweep';

export interface PlayerPhysicsState {
  /** px, giữa đáy chân. */
  readonly x: number;
  /** px, đáy chân; trục Y hướng xuống. */
  readonly y: number;
  /** px/s. */
  readonly vx: number;
  /** px/s, dương là rơi xuống. */
  readonly vy: number;
  /** Đứng trên tile rắn hoặc platform một chiều sau bước gần nhất. */
  readonly grounded: boolean;
  readonly facingLeft: boolean;
  /** Số bước còn được nhảy sau khi rời mép mà không nhảy (coyote, tối đa COYOTE_TICKS). */
  readonly coyoteTicks: number;
  /** Số bước còn giữ lần bấm nhảy chưa dùng được (jump buffer, tối đa JUMP_BUFFER_TICKS). */
  readonly jumpBufferTicks: number;
  /** Nút JUMP có được giữ ở bước trước không; chỉ cạnh lên (vừa bấm) mới tính là một lần bấm nhảy. */
  readonly jumpHeld: boolean;
}

/**
 * Trạng thái tại spawn: đứng yên, toạ độ làm tròn 0.01. Có `grid` thì `grounded` được xác định ngay (đáy chân nằm đúng
 * mặt trên tile rắn hoặc platform một chiều) nên anim đầu là IDLE và bước đầu dùng điều khiển trên đất;
 * không có `grid` thì `grounded = false` và bước đầu tiên tự phát hiện mặt đất.
 */
export function createPlayerState(
  x: number,
  y: number,
  facing: Facing = 'right',
  grid?: CollisionGrid,
): PlayerPhysicsState {
  const qx = round2(x);
  const qy = round2(y);
  const probe = grid === undefined ? null : sweepY(grid, qx, qy, 1);
  const grounded = probe !== null && probe.hit && probe.pos === qy;
  return {
    x: qx,
    y: qy,
    vx: 0,
    vy: 0,
    grounded,
    facingLeft: facing === 'left',
    coyoteTicks: grounded ? COYOTE_TICKS : 0,
    jumpBufferTicks: 0,
    jumpHeld: false,
  };
}

/** Làm tròn về 0.01 (PROTOCOL.md mục 6.2); −0 thành 0 để so sánh và băm ổn định. */
export function round2(v: number): number {
  const r = Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
}

/** Bước cuối của `stepPlayer` ở cả client và server: lượng tử hoá `x, y, vx, vy`. */
export function quantizeState(s: PlayerPhysicsState): PlayerPhysicsState {
  return { ...s, x: round2(s.x), y: round2(s.y), vx: round2(s.vx), vy: round2(s.vy) };
}

/**
 * Rơi khỏi đáy map: toàn bộ hitbox đã ở dưới mép dưới của lưới. `stepPlayer` không tự respawn;
 * server kiểm sau mỗi bước (ARCHITECTURE.md mục 8.2 bước 2b) và đưa về spawn `default` (D-38, D-39).
 */
export function isBelowMap(s: PlayerPhysicsState, grid: CollisionGrid): boolean {
  return s.y - PLAYER_HITBOX_H >= grid.heightPx;
}

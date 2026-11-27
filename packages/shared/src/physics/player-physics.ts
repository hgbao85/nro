// Vật lý người chơi dùng chung client (dự đoán) và server (mô phỏng thật): hàm thuần, tất định (ARCHITECTURE.md 9.6).
// Chỉ dùng + − × ÷ và Math.min/max/abs/floor/ceil/round; không Math.random, Date, hàm siêu việt.

import {
  AIR_ACCEL,
  AnimId,
  Buttons,
  COYOTE_TICKS,
  EntityFlags,
  GRAVITY,
  JUMP_BUFFER_TICKS,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  PLAYER_HITBOX_W,
  RUN_SPEED,
  WALK_SPEED,
} from '../constants';
import type { CollisionGrid } from './collision-grid';
import { quantizeState, type PlayerPhysicsState } from './player-state';
import { sweepX, sweepY } from './tile-sweep';

const HALF_W = PLAYER_HITBOX_W / 2;

function approach(value: number, target: number, maxDelta: number): number {
  if (value < target) return Math.min(value + maxDelta, target);
  if (value > target) return Math.max(value - maxDelta, target);
  return value;
}

/**
 * Một bước mô phỏng. `dtSec` luôn là `TICK_SEC` (0.05). Thứ tự:
 * 1. Ngang: trên đất vx = hướng × tốc độ (giữ WALK thì đi bộ 110, không thì chạy 220; LEFT+RIGHT = đứng);
 *    trên không vx tiến dần về đích với gia tốc AIR_ACCEL.
 * 2. Nhảy: lần bấm mới (cạnh lên của JUMP) hoặc lần bấm còn trong jump buffer, khi đang đứng đất hoặc còn coyote,
 *    đặt vy = −JUMP_VELOCITY. Giữ JUMP không nhảy lại; trên không không nhảy đôi.
 * 3. Trục X: quét va chạm, kẹp trong tường vô hình hai bên mép map.
 * 4. Trục Y: tích phân hình thang vyNew = min(vy + GRAVITY·dt, MAX_FALL_SPEED), dy = (vy + vyNew)/2·dt; quét va chạm.
 * 5. Cập nhật coyote, jump buffer; kết thúc bằng `quantizeState`.
 * Rơi khỏi đáy map không xử lý ở đây: người gọi kiểm `isBelowMap` sau bước.
 */
export function stepPlayer(
  state: PlayerPhysicsState,
  buttons: number,
  grid: CollisionGrid,
  dtSec: number,
): PlayerPhysicsState {
  const left = (buttons & Buttons.LEFT) !== 0;
  const right = (buttons & Buttons.RIGHT) !== 0;
  const jumpDown = (buttons & Buttons.JUMP) !== 0;
  const dir = (right ? 1 : 0) - (left ? 1 : 0);
  const targetVx = dir * ((buttons & Buttons.WALK) !== 0 ? WALK_SPEED : RUN_SPEED);
  const facingLeft = dir === 0 ? state.facingLeft : dir < 0;

  let vx = state.grounded ? targetVx : approach(state.vx, targetVx, AIR_ACCEL * dtSec);

  const pressed = jumpDown && !state.jumpHeld;
  const jumped = (pressed || state.jumpBufferTicks > 0) && (state.grounded || state.coyoteTicks > 0);
  const vy0 = jumped ? -JUMP_VELOCITY : state.vy;

  const sx = sweepX(grid, state.x, state.y, vx * dtSec);
  const x = Math.min(Math.max(sx.pos, HALF_W), grid.widthPx - HALF_W);
  if (sx.hit || x !== sx.pos) vx = 0;

  const vyNew = Math.min(vy0 + GRAVITY * dtSec, MAX_FALL_SPEED);
  const dy = ((vy0 + vyNew) / 2) * dtSec;
  const sy = sweepY(grid, x, state.y, dy);
  const grounded = sy.hit && dy > 0;

  let coyoteTicks: number;
  if (grounded) coyoteTicks = COYOTE_TICKS;
  else if (jumped) coyoteTicks = 0;
  else if (state.grounded)
    coyoteTicks = COYOTE_TICKS; // vừa rời mép trong bước này: còn được nhảy ở 2 bước sau
  else coyoteTicks = Math.max(0, state.coyoteTicks - 1);

  let jumpBufferTicks: number;
  if (jumped) jumpBufferTicks = 0;
  else if (pressed)
    jumpBufferTicks = JUMP_BUFFER_TICKS; // còn hiệu lực ở 2 bước sau lần bấm
  else jumpBufferTicks = Math.max(0, state.jumpBufferTicks - 1);

  return quantizeState({
    x,
    y: sy.pos,
    vx,
    vy: sy.hit ? 0 : vyNew,
    grounded,
    facingLeft,
    coyoteTicks,
    jumpBufferTicks,
    jumpHeld: jumpDown,
  });
}

/** Animation suy ra từ trạng thái (server gửi cho người khác, client tự suy cho mình). GĐ1 dùng 0..4. */
export function deriveAnim(state: PlayerPhysicsState): AnimId {
  if (!state.grounded) return state.vy < 0 ? AnimId.JUMP : AnimId.FALL;
  const speed = Math.abs(state.vx);
  if (speed === 0) return AnimId.IDLE;
  return speed > WALK_SPEED ? AnimId.RUN : AnimId.WALK;
}

/** Cờ vật lý cho snapshot (`FACING_LEFT`, `GROUNDED`); `LINKDEAD` do server tự OR thêm. */
export function physicsFlags(state: PlayerPhysicsState): number {
  return (state.facingLeft ? EntityFlags.FACING_LEFT : 0) | (state.grounded ? EntityFlags.GROUNDED : 0);
}

/**
 * Reconcile ở client (PROTOCOL.md mục 7.6): lấy `x, y, vx, vy, flags` của server, giữ bộ đếm nội bộ
 * (coyote, jump buffer, jumpHeld) của `base` = trạng thái trong history tại `ackSeq`.
 */
export function withServerKinematics(
  base: PlayerPhysicsState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  flags: number,
): PlayerPhysicsState {
  return {
    ...base,
    x,
    y,
    vx,
    vy,
    grounded: (flags & EntityFlags.GROUNDED) !== 0,
    facingLeft: (flags & EntityFlags.FACING_LEFT) !== 0,
  };
}

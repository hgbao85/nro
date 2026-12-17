// Hành vi di chuyển của một bot trong dải (P1-53): mỗi bước cố định 50 ms trả bitmask nút cho `move:input`, chỉ dùng
// bit của GĐ1 (BUTTONS_PHASE1_MASK). Tất định theo RNG có seed:
// - chọn hành động: chạy tới một điểm ngẫu nhiên trong dải (~70 %), đi bộ (giữ WALK, ~15 %), đứng yên 0,5–3 s (~15 %);
// - đang di chuyển thì mỗi bước có xác suất ~3 % nhảy, giữ JUMP 2 bước;
// - ra ngoài dải thì lái về dải; kẹt (dịch < 2 px trong 10 bước khi đang giữ hướng) thì nhảy.
import { Buttons, BUTTONS_PHASE1_MASK } from '@dw/shared';
import type { Rng } from './rng';

export const RUN_SHARE = 0.7;
export const WALK_SHARE = 0.15;
export const JUMP_CHANCE_PER_STEP = 0.03;
export const JUMP_HOLD_STEPS = 2;
export const IDLE_MIN_STEPS = 10; // 0,5 s
export const IDLE_MAX_STEPS = 60; // 3 s
/** Tới gần đích hơn khoảng này (px) thì coi là tới nơi. */
export const ARRIVE_PX = 8;
/** Đích mới cách vị trí hiện tại ít nhất khoảng này (px) khi dải đủ rộng. */
export const MIN_LEG_PX = 24;
export const STALL_PX = 2;
export const STALL_STEPS = 10;

export type BehaviourMode = 'run' | 'walk' | 'idle';

export interface BehaviourState {
  mode: BehaviourMode;
  targetX: number;
  idleStepsLeft: number;
  jumpStepsLeft: number;
  /** x mốc để phát hiện kẹt; null trước bước đầu. */
  anchorX: number | null;
  stallSteps: number;
}

export interface BandLike {
  min: number;
  max: number;
}

export function initialBehaviour(): BehaviourState {
  return { mode: 'idle', targetX: 0, idleStepsLeft: 0, jumpStepsLeft: 0, anchorX: null, stallSteps: 0 };
}

function pickTarget(band: BandLike, x: number, rng: Rng): number {
  const first = rng.range(band.min, band.max);
  if (Math.abs(first - x) >= MIN_LEG_PX || band.max - band.min < 2 * MIN_LEG_PX) return first;
  // Đích quá gần: chọn đầu dải xa hơn để bot thật sự di chuyển.
  return x - band.min > band.max - x ? band.min : band.max;
}

/** Chọn hành động mới cho bot đang ở `x`. */
export function pickAction(state: BehaviourState, band: BandLike, x: number, rng: Rng): BehaviourState {
  const roll = rng.next();
  if (roll < RUN_SHARE) return { ...state, mode: 'run', targetX: pickTarget(band, x, rng), idleStepsLeft: 0 };
  if (roll < RUN_SHARE + WALK_SHARE) {
    return { ...state, mode: 'walk', targetX: pickTarget(band, x, rng), idleStepsLeft: 0 };
  }
  return { ...state, mode: 'idle', idleStepsLeft: rng.int(IDLE_MIN_STEPS, IDLE_MAX_STEPS), jumpStepsLeft: 0 };
}

/** Cập nhật bộ đếm kẹt: true khi đang giữ hướng mà 10 bước liền dịch chưa tới 2 px. */
function trackStall(state: BehaviourState, x: number, steering: boolean): { state: BehaviourState; stalled: boolean } {
  if (!steering || state.anchorX === null || Math.abs(x - state.anchorX) >= STALL_PX) {
    return { state: { ...state, anchorX: x, stallSteps: 0 }, stalled: false };
  }
  const stallSteps = state.stallSteps + 1;
  if (stallSteps < STALL_STEPS) return { state: { ...state, stallSteps }, stalled: false };
  return { state: { ...state, anchorX: x, stallSteps: 0 }, stalled: true };
}

function directionBits(from: number, to: number): number {
  if (to > from) return Buttons.RIGHT;
  if (to < from) return Buttons.LEFT;
  return 0;
}

function withJump(
  state: BehaviourState,
  bits: number,
  rng: Rng,
  stalled: boolean,
): { state: BehaviourState; bits: number } {
  if (bits === 0) return { state: { ...state, jumpStepsLeft: 0 }, bits };
  if (stalled && state.jumpStepsLeft === 0) {
    return { state: { ...state, jumpStepsLeft: JUMP_HOLD_STEPS - 1 }, bits: bits | Buttons.JUMP };
  }
  if (state.jumpStepsLeft > 0) {
    return { state: { ...state, jumpStepsLeft: state.jumpStepsLeft - 1 }, bits: bits | Buttons.JUMP };
  }
  if (rng.chance(JUMP_CHANCE_PER_STEP)) {
    return { state: { ...state, jumpStepsLeft: JUMP_HOLD_STEPS - 1 }, bits: bits | Buttons.JUMP };
  }
  return { state, bits };
}

/** Một bước 50 ms của bot ở `x`: trạng thái mới và bitmask nút (⊆ BUTTONS_PHASE1_MASK). */
export function stepBehaviour(
  current: BehaviourState,
  x: number,
  band: BandLike,
  rng: Rng,
): { state: BehaviourState; buttons: number } {
  let state = current;
  let bits: number;
  if (x < band.min || x > band.max) {
    // Lái về dải; hành động đang dở bị bỏ, khi vào lại dải sẽ chọn hành động mới.
    state = { ...state, mode: 'idle', idleStepsLeft: 0 };
    bits = directionBits(x, (band.min + band.max) / 2);
  } else {
    if (state.mode === 'idle' && state.idleStepsLeft <= 0) state = pickAction(state, band, x, rng);
    if (state.mode !== 'idle' && Math.abs(state.targetX - x) <= ARRIVE_PX) state = pickAction(state, band, x, rng);
    if (state.mode === 'idle') {
      state = { ...state, idleStepsLeft: state.idleStepsLeft - 1 };
      bits = 0;
    } else {
      bits = directionBits(x, state.targetX) | (state.mode === 'walk' ? Buttons.WALK : 0);
    }
  }
  const steering = (bits & (Buttons.LEFT | Buttons.RIGHT)) !== 0;
  const stall = trackStall(state, x, steering);
  const jumped = withJump(stall.state, bits, rng, stall.stalled);
  return { state: jumped.state, buttons: jumped.bits & BUTTONS_PHASE1_MASK };
}

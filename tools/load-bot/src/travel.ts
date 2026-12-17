// Gom bot về dải trước khi đo (P1-53): bot đang ở map khác thì giữ hướng tới portal dẫn về `--map` (server tự phát
// hiện portal, D-38); đã ở đúng map thì đi về tâm dải, vào dải là xong. Kẹt (dịch < 2 px trong 10 bước) thì nhảy 2 bước.
// Hàm thuần; hết hạn gom do nơi gọi đếm.
import { Buttons, type ParsedMap } from '@dw/shared';
import { STALL_PX, STALL_STEPS } from './behaviour';

export interface TravelState {
  anchorX: number | null;
  stallSteps: number;
  jumpStepsLeft: number;
}

export interface TravelContext {
  /** Map hiện tại của bot. */
  map: ParsedMap;
  targetMapId: string;
  band: { min: number; max: number };
  x: number;
}

export type TravelDecision =
  | { kind: 'move'; state: TravelState; buttons: number }
  | { kind: 'arrived'; state: TravelState }
  | { kind: 'no-route' };

export const TRAVEL_JUMP_STEPS = 2;

export function initialTravel(): TravelState {
  return { anchorX: null, stallSteps: 0, jumpStepsLeft: 0 };
}

/** x đích trên map hiện tại: giữa portal dẫn về map đích, hoặc tâm dải khi đã ở map đích; không có đường → null. */
export function travelGoalX(ctx: TravelContext): number | null {
  if (ctx.map.mapId === ctx.targetMapId) return (ctx.band.min + ctx.band.max) / 2;
  const portal = ctx.map.portals.find((p) => p.targetMap === ctx.targetMapId);
  return portal === undefined ? null : portal.x + portal.width / 2;
}

export function travelStep(state: TravelState, ctx: TravelContext): TravelDecision {
  const onTarget = ctx.map.mapId === ctx.targetMapId;
  if (onTarget && ctx.x >= ctx.band.min && ctx.x <= ctx.band.max) {
    return { kind: 'arrived', state: initialTravel() };
  }
  const goal = travelGoalX(ctx);
  if (goal === null) return { kind: 'no-route' };
  let bits = goal > ctx.x ? Buttons.RIGHT : Buttons.LEFT;
  let next: TravelState;
  if (state.anchorX === null || Math.abs(ctx.x - state.anchorX) >= STALL_PX) {
    next = { anchorX: ctx.x, stallSteps: 0, jumpStepsLeft: Math.max(0, state.jumpStepsLeft - 1) };
    if (state.jumpStepsLeft > 0) bits |= Buttons.JUMP;
  } else if (state.jumpStepsLeft > 0) {
    next = { ...state, stallSteps: state.stallSteps + 1, jumpStepsLeft: state.jumpStepsLeft - 1 };
    bits |= Buttons.JUMP;
  } else if (state.stallSteps + 1 >= STALL_STEPS) {
    next = { anchorX: ctx.x, stallSteps: 0, jumpStepsLeft: TRAVEL_JUMP_STEPS - 1 };
    bits |= Buttons.JUMP;
  } else {
    next = { ...state, stallSteps: state.stallSteps + 1 };
  }
  return { kind: 'move', state: next, buttons: bits };
}

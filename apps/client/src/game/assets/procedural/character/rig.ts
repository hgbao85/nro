// Khung xương đã đặt tư thế: đầu, thân và khớp vai–khuỷu–nắm đấm, hông–gối–bàn chân của một frame (dáng × tư thế).
// Bộ vẽ tộc/tóc chỉ đọc rig này nên mọi tộc dùng chung bảng animation và đường chân.
import {
  ARM_W,
  BELT_Y,
  BODY_CENTER_X,
  GROUND_Y,
  HIP_Y,
  LEG_TOP,
  spanX,
  torsoWidthAt,
  type BodyShape,
  type Box,
} from './body-shape';
import type { LegPose, Pose } from './poses';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface ArmRig {
  readonly shoulder: Point; // góc trên-trái của tay rộng 2 pixel ở vai
  readonly elbow: Point;
  readonly hand: Point; // góc trên-trái của nắm đấm 2×2
}

export interface LegRig {
  readonly hip: Point; // cột giữa của chân rộng 3 pixel
  readonly knee: Point;
  readonly foot: Point; // hàng đế giày
}

export interface Span {
  readonly x0: number;
  readonly x1: number;
}

export interface Rig {
  readonly shape: BodyShape;
  readonly head: Box;
  readonly lean: number; // tổng đổ người (tộc + tư thế)
  readonly dy: number;
  readonly torsoTop: number;
  readonly beltY: number;
  readonly hipY: number;
  readonly backArm: ArmRig;
  readonly frontArm: ArmRig;
  readonly backLeg: LegRig;
  readonly frontLeg: LegRig;
  readonly tail: { readonly dx: number; readonly dy: number };
  /** Dải ngang của thân tại hàng y (đã đặt tư thế); ngoài thân → undefined. */
  torsoSpan(y: number): Span | undefined;
}

/** Độ lệch ngang của hàng thân thứ `row` (0 = vai, 5 = hông) khi đổ người `lean`. */
function leanShift(lean: number, row: number): number {
  return Math.round((lean * (5 - row)) / 5);
}

function legRig(x: number, dy: number, pose: LegPose): LegRig {
  const hip = { x, y: LEG_TOP + dy };
  const foot = { x: x + pose.foot[0], y: GROUND_Y - pose.foot[1] };
  const knee = {
    x: Math.round((hip.x + foot.x) / 2) + pose.bend,
    y: Math.round((hip.y + foot.y) / 2) - pose.kneeUp,
  };
  return { hip, knee, foot };
}

export function buildRig(shape: BodyShape, pose: Pose): Rig {
  const lean = shape.lean + pose.lean;
  const dy = pose.dy;
  const torsoTop = shape.torsoTop + dy;
  const torsoSpan = (y: number): Span | undefined => {
    const base = y - dy;
    const w = torsoWidthAt(shape, base);
    if (w === undefined) return undefined;
    const s = spanX(w);
    const shift = leanShift(lean, base - shape.torsoTop);
    return { x0: s.x0 + shift, x1: s.x1 + shift };
  };
  const top = torsoSpan(torsoTop) ?? { x0: 12, x1: 19 };
  const arm = (shoulderX: number, p: Pose['frontArm']): ArmRig => {
    const shoulder = { x: shoulderX, y: torsoTop };
    return {
      shoulder,
      elbow: { x: shoulder.x + p.elbow[0], y: shoulder.y + p.elbow[1] },
      hand: { x: BODY_CENTER_X + p.hand[0] + lean, y: torsoTop + p.hand[1] },
    };
  };
  return {
    shape,
    head: { ...shape.head, x: shape.head.x + lean, y: shape.head.y + dy },
    lean,
    dy,
    torsoTop,
    beltY: BELT_Y + dy,
    hipY: HIP_Y + dy,
    backArm: arm(top.x0, pose.backArm),
    frontArm: arm(top.x1 - ARM_W + 1, pose.frontArm),
    backLeg: legRig(shape.backLegX, dy, pose.backLeg),
    frontLeg: legRig(shape.frontLegX, dy, pose.frontLeg),
    tail: { dx: pose.tailDx, dy: pose.tailDy },
    torsoSpan,
  };
}

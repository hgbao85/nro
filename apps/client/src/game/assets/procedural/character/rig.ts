// Khung xương đã đặt tư thế: toạ độ đầu, thân, tay, chân của một frame (dáng × tư thế). Các bộ vẽ tộc/tóc chỉ đọc
// rig này nên mọi tộc dùng chung bảng animation và đường chân.
import { GROUND_Y, HIP_Y, LEG_TOP, spanX, torsoWidthAt, type BodyShape, type Box } from './body-shape';
import type { Pose } from './poses';

export interface LimbRig {
  readonly x: number; // cột trái của chi ở gốc
  readonly y0: number; // hàng gốc
  readonly y1: number; // hàng đầu mút
  readonly dx: number; // lệch ngang ở đầu mút
  readonly w: number;
}

export interface Span {
  readonly x0: number;
  readonly x1: number;
}

export interface Rig {
  readonly shape: BodyShape;
  readonly head: Box;
  readonly torsoTop: number;
  readonly hipY: number;
  readonly backArm: LimbRig;
  readonly frontArm: LimbRig;
  readonly backLeg: LimbRig;
  readonly frontLeg: LimbRig;
  readonly tail: { readonly dx: number; readonly dy: number };
  /** Dải ngang của thân tại hàng y (đã đặt tư thế); ngoài thân → undefined. */
  torsoSpan(y: number): Span | undefined;
}

export function buildRig(shape: BodyShape, pose: Pose): Rig {
  const lean = shape.lean + pose.lean;
  const dy = pose.dy;
  const shoulder = spanX(shape.shoulderW);
  const torsoSpan = (y: number): Span | undefined => {
    const base = y - dy;
    const w = torsoWidthAt(shape, base);
    if (w === undefined) return undefined;
    const row = base - shape.torsoTop;
    const shift = base === HIP_Y ? 0 : row < 2 ? lean : Math.floor(lean / 2);
    const s = spanX(w);
    return { x0: s.x0 + shift, x1: s.x1 + shift };
  };
  const armTop = shape.torsoTop + 1 + dy;
  const arm = (x: number, lift: number, adx: number): LimbRig => ({
    x,
    y0: armTop,
    y1: HIP_Y + 1 + dy - lift,
    dx: adx,
    w: shape.armW,
  });
  const leg = (x: number, lift: number, ldx: number): LimbRig => ({
    x,
    y0: LEG_TOP + dy,
    y1: GROUND_Y - lift,
    dx: ldx,
    w: shape.legW,
  });
  return {
    shape,
    head: { ...shape.head, x: shape.head.x + lean, y: shape.head.y + dy },
    torsoTop: shape.torsoTop + dy,
    hipY: HIP_Y + dy,
    backArm: arm(shoulder.x0 + lean, pose.backArm.lift, pose.backArm.dx),
    frontArm: arm(shoulder.x1 - shape.armW + 1 + lean, pose.frontArm.lift, pose.frontArm.dx),
    backLeg: leg(shape.legBackX, pose.backLeg.lift, pose.backLeg.dx),
    frontLeg: leg(shape.legFrontX, pose.frontLeg.lift, pose.frontLeg.dx),
    tail: { dx: pose.tailDx, dy: pose.tailDy },
    torsoSpan,
  };
}

/** Lệch ngang của chi tại hàng thứ `i` (0 = gốc), nội suy tuyến tính tới `dx` ở đầu mút. */
export function limbOffset(limb: LimbRig, i: number): number {
  const rows = limb.y1 - limb.y0;
  return rows <= 0 ? limb.dx : Math.round((limb.dx * i) / rows);
}

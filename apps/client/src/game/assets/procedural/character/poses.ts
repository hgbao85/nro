// Tư thế từng frame (D-48, ASSETS.md mục 4.3): IDLE là thế thủ võ thuật (hai nắm đấm trước ngực, nhún 2 nhịp);
// WALK bước thủ, tay đánh nhẹ; RUN đổ người về trước, tay vung mạnh; JUMP frame 0 bật lên vươn tay, frame 1 co gối;
// FALL tay dang, tóc/vạt áo bay ngược lên. Tóc dài, đai và vạt áo trễ nhịp 1 frame ở các animation lặp.
import type { AnimStateName } from '../../texture-keys';

/** [dx, dy] pixel art. */
export type Vec = readonly [number, number];

export interface ArmPose {
  readonly elbow: Vec; // lệch so với vai
  readonly hand: Vec; // vị trí nắm đấm so với (BODY_CENTER_X, hàng vai), dương = về trước / xuống dưới
}

export interface LegPose {
  readonly foot: Vec; // [lệch ngang so với hông, độ nhấc khỏi mặt đất]
  readonly bend: number; // gối đẩy về trước so với trung điểm hông–bàn chân
  readonly kneeUp: number; // gối nâng lên so với trung điểm hông–bàn chân (co gối khi nhảy)
}

export interface Pose {
  readonly dy: number; // thân hạ xuống (pixel art)
  readonly lean: number; // đầu và vai đổ về trước
  readonly frontArm: ArmPose;
  readonly backArm: ArmPose;
  readonly frontLeg: LegPose;
  readonly backLeg: LegPose;
  readonly tailDx: number; // đuôi tóc/vạt áo/đai lệch ngang so với gốc (âm = bay về sau)
  readonly tailDy: number; // âm = bay lên
}

interface AnimTable {
  readonly dy: readonly number[];
  readonly lean: number;
  readonly frontArm: readonly ArmPose[];
  readonly backArm: readonly ArmPose[];
  readonly frontLeg: readonly LegPose[];
  readonly backLeg: readonly LegPose[];
  readonly trail: readonly number[]; // độ bay về sau do chuyển động ngang
  readonly rise: readonly number[]; // độ bay lên (dương) / rủ xuống (âm)
  readonly lagged: boolean; // vòng lặp: đuôi tóc dùng chuyển động của frame trước
}

const arm = (ex: number, ey: number, hx: number, hy: number): ArmPose => ({ elbow: [ex, ey], hand: [hx, hy] });
const leg = (dx: number, lift: number, bend = 0, kneeUp = 0): LegPose => ({ foot: [dx, lift], bend, kneeUp });

// Thế thủ: tay trước thấp và gần ngực, tay sau cao ngang cằm; chân trước bước lên, chân sau lùi, gối hơi chùng.
const GUARD_FRONT = arm(0, 3, 4, 2);
const GUARD_BACK = arm(2, 2, 6, -1);

const TABLES: Readonly<Partial<Record<AnimStateName, AnimTable>>> = {
  idle: {
    dy: [0, 0, 1, 1],
    lean: 0,
    frontArm: [GUARD_FRONT, GUARD_FRONT, GUARD_FRONT, GUARD_FRONT],
    backArm: [GUARD_BACK, GUARD_BACK, GUARD_BACK, GUARD_BACK],
    frontLeg: [leg(2, 0, 1), leg(2, 0, 1), leg(2, 0, 2), leg(2, 0, 2)],
    backLeg: [leg(-2, 0, -1), leg(-2, 0, -1), leg(-2, 0, -2), leg(-2, 0, -2)],
    trail: [0, 0, 0, 0],
    rise: [0, 0, -1, -1],
    lagged: true,
  },
  walk: {
    dy: [0, 1, 0, 0, 1, 0],
    lean: 0,
    frontArm: [arm(-1, 3, 1, 4), arm(0, 3, 2, 3), arm(0, 3, 3, 2), arm(0, 3, 4, 2), arm(0, 3, 3, 2), arm(0, 3, 2, 3)],
    backArm: [arm(1, 3, 6, 0), arm(1, 3, 5, 1), arm(1, 3, 4, 2), arm(1, 3, 3, 3), arm(1, 3, 4, 2), arm(1, 3, 5, 1)],
    frontLeg: [leg(3, 0), leg(1, 0, 1), leg(-1, 0), leg(-3, 0), leg(-1, 2, 2), leg(1, 1, 1)],
    backLeg: [leg(-3, 0), leg(-1, 2, 2), leg(1, 1, 1), leg(3, 0), leg(1, 0, 1), leg(-1, 0)],
    trail: [1, 2, 1, 1, 2, 1],
    rise: [0, 0, 0, 0, 0, 0],
    lagged: true,
  },
  run: {
    dy: [0, 1, 0, 0, 1, 0],
    lean: 3,
    frontArm: [
      arm(-2, 2, -5, 3),
      arm(-1, 3, -2, 4),
      arm(1, 3, 3, 2),
      arm(2, 2, 6, -1),
      arm(1, 3, 3, 2),
      arm(-1, 3, -2, 4),
    ],
    backArm: [
      arm(2, 2, 6, -1),
      arm(1, 3, 3, 2),
      arm(-1, 3, -2, 4),
      arm(-2, 2, -5, 3),
      arm(-1, 3, -2, 4),
      arm(1, 3, 3, 2),
    ],
    frontLeg: [leg(4, 0, 1), leg(1, 0, 1), leg(-3, 0), leg(-4, 3, -1), leg(0, 4, 3), leg(3, 3, 2)],
    backLeg: [leg(-4, 3, -1), leg(0, 4, 3), leg(3, 3, 2), leg(4, 0, 1), leg(1, 0, 1), leg(-3, 0)],
    trail: [2, 3, 2, 2, 3, 2],
    rise: [0, 1, 0, 0, 1, 0],
    lagged: true,
  },
  jump: {
    // frame 0 bật lên: tay trước vươn chéo lên trước mặt (nắm đấm ngang trán, ra ngoài đầu), tay sau vung ra sau;
    // frame 1 co gối: gối trước nâng lên ngang đai ra trước thân, cẳng chân gập về dưới hông (khối gọn ≤ 12 pixel)
    dy: [1, 0],
    lean: 0,
    frontArm: [arm(3, -3, 6, -8), arm(-1, 2, 3, 1)],
    backArm: [arm(-2, 2, -6, 3), arm(1, 2, 5, -1)],
    frontLeg: [leg(1, 1, 1), leg(2, 3, 4, 4)],
    backLeg: [leg(-2, 2, 0), leg(0, 3, 3, 3)],
    trail: [0, 1],
    rise: [0, -2],
    lagged: false,
  },
  fall: {
    dy: [0, 0],
    lean: 0,
    frontArm: [arm(2, 1, 8, 1), arm(2, 0, 8, 0)],
    backArm: [arm(-2, 1, -9, 1), arm(-2, 0, -9, 0)],
    frontLeg: [leg(2, 1, 1), leg(2, 2, 1)],
    backLeg: [leg(-2, 2, -1), leg(-2, 1, -1)],
    trail: [1, 1],
    rise: [2, 3],
    lagged: false,
  },
};

export function framePose(state: AnimStateName, frame: number): Pose {
  const t = TABLES[state];
  if (t === undefined) throw new RangeError(`Chưa có tư thế cho "${state}" (GĐ2+)`);
  const n = t.dy.length;
  const i = ((frame % n) + n) % n;
  const src = t.lagged ? (i + n - 1) % n : i; // trễ nhịp 1 frame
  const dy = t.dy[i] ?? 0;
  const prevDy = t.dy[src] ?? 0;
  const pick = <T>(list: readonly T[], fallback: T): T => list[i] ?? fallback;
  return {
    dy,
    lean: t.lean,
    frontArm: pick(t.frontArm, GUARD_FRONT),
    backArm: pick(t.backArm, GUARD_BACK),
    frontLeg: pick(t.frontLeg, leg(0, 0)),
    backLeg: pick(t.backLeg, leg(0, 0)),
    tailDx: -(t.trail[src] ?? 0),
    tailDy: prevDy - dy - (t.rise[src] ?? 0),
  };
}

/** Số frame có tư thế (để kiểm bảng). */
export function poseFrameCount(state: AnimStateName): number {
  return TABLES[state]?.dy.length ?? 0;
}

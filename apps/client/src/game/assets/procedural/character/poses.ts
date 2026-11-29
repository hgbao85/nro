// Tư thế từng frame (ASSETS.md mục 4.3): idle nhấp nhô 1 pixel art; walk/run chu kỳ hai bước, frame 0 và 3 chạm đất;
// jump: frame 0 bật lên, frame 1 bay lên; fall: tóc/vạt áo bay ngược lên. Tóc dài và vạt áo trễ nhịp 1 frame.
import type { AnimStateName } from '../../texture-keys';

export interface LimbPose {
  readonly dx: number; // lệch ngang ở đầu mút (bàn chân/bàn tay), dương = về phía trước
  readonly lift: number; // nâng đầu mút lên (pixel art)
}

export interface Pose {
  readonly dy: number; // thân trên hạ xuống (pixel art)
  readonly lean: number; // đầu và vai nghiêng về trước
  readonly frontLeg: LimbPose;
  readonly backLeg: LimbPose;
  readonly frontArm: LimbPose;
  readonly backArm: LimbPose;
  readonly tailDx: number; // đuôi tóc/vạt áo lệch ngang so với gốc (âm = bay về sau)
  readonly tailDy: number; // âm = bay lên
}

/** Cặp (dx, lift) của từng frame, xếp phẳng: [dx0, lift0, dx1, lift1, ...]. */
type Pairs = readonly number[];

interface AnimTable {
  readonly dy: readonly number[];
  readonly lean: number;
  readonly frontLeg: Pairs;
  readonly backLeg: Pairs;
  readonly frontArm: Pairs;
  readonly backArm: Pairs;
  readonly trail: readonly number[]; // độ bay về sau do chuyển động ngang
  readonly rise: readonly number[]; // độ bay lên (dương) / rủ xuống (âm)
  readonly lagged: boolean; // vòng lặp: đuôi tóc dùng chuyển động của frame trước
}

const still = (n: number): number[] => Array.from({ length: n * 2 }, () => 0);

const TABLES: Readonly<Partial<Record<AnimStateName, AnimTable>>> = {
  idle: {
    dy: [0, 0, 1, 1],
    lean: 0,
    frontLeg: still(4),
    backLeg: still(4),
    frontArm: still(4),
    backArm: still(4),
    trail: [0, 0, 0, 0],
    rise: [0, 0, 0, 0],
    lagged: true,
  },
  walk: {
    dy: [0, 1, 0, 0, 1, 0],
    lean: 0,
    frontLeg: [2, 0, 1, 0, 0, 0, -2, 0, -1, 1, 0, 1],
    backLeg: [-2, 0, -1, 1, 0, 1, 2, 0, 1, 0, 0, 0],
    frontArm: [-2, 0, -1, 0, 0, 0, 2, 0, 1, 0, 0, 0],
    backArm: [2, 0, 1, 0, 0, 0, -2, 0, -1, 0, 0, 0],
    trail: [1, 2, 1, 1, 2, 1],
    rise: [0, 0, 0, 0, 0, 0],
    lagged: true,
  },
  run: {
    dy: [0, 1, 0, 0, 1, 0],
    lean: 1,
    frontLeg: [3, 0, 1, 0, -1, 0, -3, 1, -1, 2, 1, 2],
    backLeg: [-3, 1, -1, 2, 1, 2, 3, 0, 1, 0, -1, 0],
    frontArm: [-3, 1, -1, 1, 1, 1, 3, 1, 1, 1, -1, 1],
    backArm: [3, 1, 1, 1, -1, 1, -3, 1, -1, 1, 1, 1],
    trail: [2, 3, 2, 2, 3, 2],
    rise: [0, 1, 0, 0, 1, 0],
    lagged: true,
  },
  jump: {
    dy: [1, 0],
    lean: 0,
    frontLeg: [1, 0, 1, 2],
    backLeg: [-1, 0, -1, 3],
    frontArm: [-2, 0, 1, 3],
    backArm: [2, 0, -1, 3],
    trail: [0, 1],
    rise: [0, -2],
    lagged: false,
  },
  fall: {
    dy: [0, 0],
    lean: 0,
    frontLeg: [1, 1, 0, 1],
    backLeg: [-1, 2, -1, 1],
    frontArm: [1, 2, 1, 3],
    backArm: [-1, 2, -1, 3],
    trail: [1, 1],
    rise: [2, 3],
    lagged: false,
  },
};

const limb = (pairs: Pairs, i: number): LimbPose => ({ dx: pairs[i * 2] ?? 0, lift: pairs[i * 2 + 1] ?? 0 });

export function framePose(state: AnimStateName, frame: number): Pose {
  const t = TABLES[state];
  if (t === undefined) throw new RangeError(`Chưa có tư thế cho "${state}" (GĐ2+)`);
  const n = t.dy.length;
  const i = ((frame % n) + n) % n;
  const src = t.lagged ? (i + n - 1) % n : i; // trễ nhịp 1 frame
  const dy = t.dy[i] ?? 0;
  const prevDy = t.dy[src] ?? 0;
  return {
    dy,
    lean: t.lean,
    frontLeg: limb(t.frontLeg, i),
    backLeg: limb(t.backLeg, i),
    frontArm: limb(t.frontArm, i),
    backArm: limb(t.backArm, i),
    tailDx: -(t.trail[src] ?? 0),
    tailDy: prevDy - dy - (t.rise[src] ?? 0),
  };
}

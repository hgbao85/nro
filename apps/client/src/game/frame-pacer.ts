// Nhịp vẽ của Phaser (A-271, ARCHITECTURE.md mục 6.4): giảm tải CPU/GPU trên màn tần số cao mà không phá nhịp khung.
// Ước lượng tần số làm tươi Hz từ trung vị FRAME_PACER_SAMPLES khoảng cách rAF gần nhất (kể cả lượt bị bỏ), rồi chỉ vẽ
// mỗi `stride` lượt một lần, stride = max(1, floor(Hz / RENDER_TARGET_FPS + FRAME_PACER_STRIDE_TOLERANCE)), có trễ
// ± FRAME_PACER_STRIDE_HYSTERESIS để không nhảy qua lại khi rAF dao động: màn tới ≈ 113 Hz vẽ mọi khung (lên stride 2
// từ ≈ 114 Hz, về 1 dưới ≈ 108 Hz); 120 Hz → 60, 144 Hz → 72, 165 Hz → 82,5, 240 Hz → 60 khung/giây, khoảng cách giữa
// hai khung vẽ luôn đều. Máy quá tải làm rAF thưa đi → trung vị tăng → stride về 1, không bỏ thêm khung. Thời gian của
// lượt bị bỏ được cộng vào delta của khung vẽ kế tiếp (tween, fade, camera vẫn đúng giờ). TS thuần, không import Phaser.
import {
  FRAME_PACER_SAMPLES,
  FRAME_PACER_STRIDE_HYSTERESIS,
  FRAME_PACER_STRIDE_TOLERANCE,
  RENDER_TARGET_FPS,
} from './game-constants';

/** Khoảng rAF dài hơn mức này (tab vừa hiện lại, máy treo) không dùng để ước lượng tần số. */
const MAX_SAMPLE_MS = 250;
/** Số mẫu tối thiểu trước khi bỏ khung; trước đó vẽ mọi lượt. */
const MIN_SAMPLES = 10;

/** Sai số làm tròn khi so `Hz / target + tolerance ± trễ` với số nguyên (114/60 + 0,15 − 0,05 phải là 2, không 1,999…). */
const EPSILON = 1e-9;

const strideAt = (ratio: number, offset: number): number =>
  Math.max(1, Math.floor(ratio + FRAME_PACER_STRIDE_TOLERANCE + offset + EPSILON));

/**
 * Số lượt rAF cho mỗi khung vẽ khi khoảng cách rAF điển hình là `intervalMs`. Có `current`: giữ nguyên nếu ước lượng
 * chỉ lệch trong khoảng ± FRAME_PACER_STRIDE_HYSTERESIS.
 */
export function strideFor(intervalMs: number, current?: number, targetFps: number = RENDER_TARGET_FPS): number {
  if (!(intervalMs > 0)) return 1;
  const ratio = 1_000 / intervalMs / targetFps;
  if (
    current !== undefined &&
    current >= strideAt(ratio, -FRAME_PACER_STRIDE_HYSTERESIS) &&
    current <= strideAt(ratio, FRAME_PACER_STRIDE_HYSTERESIS)
  ) {
    return current;
  }
  return strideAt(ratio, 0);
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const hi = sorted[mid] ?? 0;
  return sorted.length % 2 === 1 ? hi : ((sorted[mid - 1] ?? hi) + hi) / 2;
}

export class FramePacer {
  private readonly intervals: number[] = [];
  private cursor = 0;
  private stride = 1;
  private skipped = 0;
  private carriedMs = 0;

  constructor(
    private readonly targetFps: number = RENDER_TARGET_FPS,
    private readonly sampleCount: number = FRAME_PACER_SAMPLES,
  ) {}

  /** Số lượt rAF cho mỗi khung vẽ hiện tại (1 = vẽ mọi lượt). */
  get currentStride(): number {
    return this.stride;
  }

  /**
   * Một lượt rAF cách lượt trước `deltaMs`. Trả delta cho `game.step` (cộng cả các lượt vừa bỏ) nếu vẽ lượt này, null
   * nếu bỏ.
   */
  frame(deltaMs: number): number | null {
    this.sample(deltaMs);
    this.carriedMs += Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0;
    if (this.skipped + 1 < this.stride) {
      this.skipped += 1;
      return null;
    }
    this.skipped = 0;
    const elapsed = this.carriedMs;
    this.carriedMs = 0;
    return elapsed;
  }

  private sample(deltaMs: number): void {
    if (!(deltaMs > 0) || deltaMs > MAX_SAMPLE_MS) return;
    if (this.intervals.length < this.sampleCount) this.intervals.push(deltaMs);
    else this.intervals[this.cursor] = deltaMs;
    this.cursor = (this.cursor + 1) % this.sampleCount;
    if (this.intervals.length >= MIN_SAMPLES) {
      this.stride = strideFor(median(this.intervals), this.stride, this.targetFps);
    }
  }
}

/** Phần của `Phaser.Game` mà FramePacer bọc (khai báo theo cấu trúc để file này không import Phaser). */
export interface SteppableGame {
  step(time: number, delta: number): void;
}

/**
 * Bọc `game.step`: lượt rAF bị FramePacer bỏ thì không cập nhật/vẽ gì; lượt được vẽ nhận delta cộng dồn của các lượt đã
 * bỏ. Gọi trong `postBoot` của Phaser: `Game.start` gắn `this.step.bind(this)` vào vòng lặp rAF ngay sau đó.
 */
export function installFramePacer(game: SteppableGame, pacer: FramePacer): void {
  const step = game.step.bind(game);
  game.step = (time: number, delta: number): void => {
    const elapsed = pacer.frame(delta);
    if (elapsed !== null) step(time, elapsed);
  };
}

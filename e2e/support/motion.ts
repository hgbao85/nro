// Đo chuyển động từ `world:snapshot` (PROTOCOL.md mục 5.11, 7.6): tuple self `[x, y, vx, vy, flags]` là vị trí server
// sau mọi input đến `ackSeq`. Không phải input nào được ack cũng là một bước 50 ms (D-35): hàng đợi tràn bỏ input cũ
// nhất lúc nhận, input vượt ngân sách bị bỏ trong tick, cả hai vẫn được ack; cả hai xảy ra đúng lúc input tới server
// thành từng đợt (máy quá tải). Vì vậy tốc độ chỉ đo trên cặp snapshot liên tiếp cách đúng 1 tick có
// 1 ≤ ΔackSeq ≤ MAX_INPUTS_PER_TICK: cặp như vậy không chứa input bị bỏ do tràn hàng đợi (tràn nghĩa là hàng đợi
// ≥ INPUT_QUEUE_MAX nên tick lấy đủ MAX_INPUTS_PER_TICK input, ΔackSeq ≥ MAX_INPUTS_PER_TICK + 1), và Δx phải đúng bằng
// n bước, 0 ≤ n ≤ ΔackSeq (ΔackSeq − n input bị bỏ vì vượt ngân sách). Số đo không phụ thuộc nhịp frame, độ trễ mạng
// hay việc input tới thành đợt (T4).
import { sharedGame, sharedNet } from './shared';
import type { SocketFrameLog } from './socket-frames';

const { EntityFlags, GRAVITY, JUMP_VELOCITY, MAX_FALL_SPEED, TICK_SEC } = sharedGame;
const { MAX_INPUTS_PER_TICK } = sharedNet;

/** Lệch tối đa (px) của Δx một cặp so với số bước nguyên khi tốc độ đúng (vị trí trên dây làm tròn 2 chữ số). */
export const MAX_STEP_DX_ERROR_PX = 0.02;

export interface SelfSample {
  /** Chỉ số frame trong log. */
  index: number;
  at: number;
  tick: number;
  ackSeq: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  flags: number;
}

function isNumberArray(value: unknown, length: number): value is number[] {
  return Array.isArray(value) && value.length >= length && value.slice(0, length).every((v) => typeof v === 'number');
}

/** Tuple self của mọi `world:snapshot` nhận được từ frame `fromIndex` trở đi. */
export function selfSamples(frames: SocketFrameLog, fromIndex = 0): SelfSample[] {
  const out: SelfSample[] = [];
  for (const f of frames.received('world:snapshot')) {
    if (f.index < fromIndex) continue;
    const snap = f.args[0];
    if (!Array.isArray(snap) || typeof snap[0] !== 'number' || typeof snap[1] !== 'number') continue;
    const self: unknown = snap[2];
    if (!isNumberArray(self, 5)) continue;
    const [x, y, vx, vy, flags] = self as [number, number, number, number, number];
    out.push({ index: f.index, at: f.at, tick: snap[0], ackSeq: snap[1], x, y, vx, vy, flags });
  }
  return out;
}

export function isGrounded(sample: { flags: number }): boolean {
  return (sample.flags & EntityFlags.GROUNDED) !== 0;
}

export interface SpeedMeasure {
  /** px/s, có dấu: tổng Δx của các cặp hợp lệ (trừ cặp bất thường) / (số bước × TICK_SEC). */
  speed: number;
  /** Số bước server (stepPlayer có input) suy ra từ các cặp hợp lệ. */
  steps: number;
  /** Số cặp hợp lệ (Δtick = 1, 1 ≤ ΔackSeq ≤ MAX_INPUTS_PER_TICK, đứng đất, vx đúng). */
  pairs: number;
  /** Input được ack trong các cặp hợp lệ mà không tạo bước (bỏ vì vượt ngân sách, D-35). */
  budgetDropped: number;
  /** Cặp hợp lệ mà Δx không phải số bước nguyên trong [0, ΔackSeq] (tốc độ sai hoặc va chạm). */
  irregular: number;
  /** Độ lệch lớn nhất (px) giữa Δx của một cặp và số bước nguyên gần nhất. */
  maxStepError: number;
  /** Cả đoạn từ cặp hợp lệ đầu tới cuối, để ghi chú tải máy: input được ack, số tick, số bước suy từ Δx tổng. */
  span: { acked: number; ticks: number; stepsFromDx: number; ackedWithoutStep: number };
}

/**
 * Tốc độ trên đất đo theo từng tick (xem đầu file) trong mọi snapshot đứng đất có `vx === expectedVx` (đang giữ đúng
 * hướng/chế độ). `null` nếu không có cặp hợp lệ nào có bước.
 */
export function measureGroundSpeed(samples: readonly SelfSample[], expectedVx: number): SpeedMeasure | null {
  const stepPx = Math.abs(expectedVx) * TICK_SEC;
  const holding = (s: SelfSample): boolean => isGrounded(s) && s.vx === expectedVx;
  let steps = 0;
  let pairs = 0;
  let budgetDropped = 0;
  let irregular = 0;
  let maxStepError = 0;
  let sumDx = 0;
  let first: SelfSample | null = null;
  let last: SelfSample | null = null;
  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    if (a === undefined || b === undefined || !holding(a) || !holding(b) || b.tick - a.tick !== 1) continue;
    const acked = b.ackSeq - a.ackSeq;
    if (acked < 1 || acked > MAX_INPUTS_PER_TICK) continue;
    const dx = b.x - a.x;
    const n = Math.round((dx * Math.sign(expectedVx)) / stepPx);
    pairs += 1;
    first ??= a;
    last = b;
    if (n < 0 || n > acked) {
      irregular += 1;
      continue;
    }
    sumDx += dx;
    maxStepError = Math.max(maxStepError, Math.abs(Math.abs(dx) - n * stepPx));
    steps += n;
    budgetDropped += acked - n;
  }
  if (steps === 0 || first === null || last === null) return null;
  const acked = last.ackSeq - first.ackSeq;
  const stepsFromDx = Math.abs(last.x - first.x) / stepPx;
  return {
    speed: sumDx / (steps * TICK_SEC),
    steps,
    pairs,
    budgetDropped,
    irregular,
    maxStepError,
    span: { acked, ticks: last.tick - first.tick, stepsFromDx, ackedWithoutStep: acked - stepsFromDx },
  };
}

/** Đỉnh nhảy theo đúng tích phân hình thang của `stepPlayer` (ARCHITECTURE.md mục 9.6): 106.75 px với hằng GĐ1. */
export function expectedJumpApex(): number {
  let vy = -JUMP_VELOCITY;
  let y = 0;
  let minY = 0;
  while (vy < 0) {
    const next = Math.min(vy + GRAVITY * TICK_SEC, MAX_FALL_SPEED);
    y += ((vy + next) / 2) * TICK_SEC;
    minY = Math.min(minY, y);
    vy = next;
  }
  return -minY;
}

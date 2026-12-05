// Xử lý input phía server (P1-28, D-35, PROTOCOL.md mục 7.1–7.2). TS thuần, không import NestJS.
// Lớp 1: token bucket chống spam (gọi từ inbound pipeline của session, bước 3).
// Lớp 2: hàng đợi ≤ 20, ≤ 3 input/tick (kể cả input bị bỏ), ngân sách thời gian, bước trung tính khi đứng chờ quá lâu.
// Mọi mốc thời gian là ms đơn điệu của GAME_CLOCK.
import {
  BUTTONS_PHASE1_MASK,
  type CollisionGrid,
  ERROR_EMIT_MIN_INTERVAL_MS,
  INPUT_BUCKET_CAPACITY,
  INPUT_BUDGET_MAX,
  INPUT_BUDGET_START,
  INPUT_OVER_BUDGET_GAP_MS,
  INPUT_OVER_BUDGET_GRACE_MS,
  INPUT_QUEUE_MAX,
  INPUT_STALL_MAX_TICKS,
  MAX_INPUTS_PER_TICK,
  type PlayerPhysicsState,
  stepPlayer,
  TICK_SEC,
} from '@dw/shared';
import { createInputState, type InputState } from './input-state';
import { msUntilToken, takeToken as takeBucketToken } from './token-bucket';

export interface InputProcessorOptions {
  inputMaxPerSec: number; // env INPUT_MAX_PER_SEC
  bucketCapacity: number; // INPUT_BUCKET_CAPACITY
  queueMax: number; // INPUT_QUEUE_MAX
  maxInputsPerTick: number; // MAX_INPUTS_PER_TICK
  budgetMax: number; // INPUT_BUDGET_MAX
  budgetStart: number; // INPUT_BUDGET_START
  stallMaxTicks: number; // INPUT_STALL_MAX_TICKS
  overBudgetGraceMs: number; // INPUT_OVER_BUDGET_GRACE_MS
  overBudgetGapMs: number; // INPUT_OVER_BUDGET_GAP_MS
  violationMinIntervalMs: number; // ERROR_EMIT_MIN_INTERVAL_MS (PROTOCOL.md mục 3.5)
}

/** Chỉ tốc độ nạp đọc từ env (D-17); các giới hạn còn lại là hằng của @dw/shared (D-35). */
export function inputProcessorOptions(inputMaxPerSec: number): InputProcessorOptions {
  return {
    inputMaxPerSec,
    bucketCapacity: INPUT_BUCKET_CAPACITY,
    queueMax: INPUT_QUEUE_MAX,
    maxInputsPerTick: MAX_INPUTS_PER_TICK,
    budgetMax: INPUT_BUDGET_MAX,
    budgetStart: INPUT_BUDGET_START,
    stallMaxTicks: INPUT_STALL_MAX_TICKS,
    overBudgetGraceMs: INPUT_OVER_BUDGET_GRACE_MS,
    overBudgetGapMs: INPUT_OVER_BUDGET_GAP_MS,
    violationMinIntervalMs: ERROR_EMIT_MIN_INTERVAL_MS,
  };
}

export interface AcceptResult {
  code: 'SEQ_INVALID' | null;
  /** Hàng đợi tràn, input cũ nhất bị bỏ (chỉ tăng metric, không error, không vi phạm). */
  droppedOldest: boolean;
  /** Có ít nhất một nút GĐ1 được giữ (cập nhật `lastActiveAt` cho IDLE_TIMEOUT). */
  active: boolean;
}

export interface TickStepResult {
  phys: PlayerPhysicsState;
  violation: 'INPUT_OVER_BUDGET' | null;
  /** Số lần `stepPlayer` đã chạy trong tick (input thật hoặc bước trung tính). */
  steps: number;
  /** Số input đã lấy khỏi hàng đợi (kể cả input bị bỏ vì vượt ngân sách). */
  consumed: number;
}

export class InputProcessor {
  constructor(readonly opts: InputProcessorOptions) {}

  createState(nowMs: number): InputState {
    return createInputState(this.opts.bucketCapacity, this.opts.budgetStart, nowMs);
  }

  /** Gắn socket (kết nối mới, resume, đăng nhập đè): đặt lại toàn bộ, bucket đầy, seq về 0 (PROTOCOL.md mục 7.1). */
  resetForSocket(s: InputState, nowMs: number): void {
    s.bucket.tokens = this.opts.bucketCapacity;
    s.bucket.updatedAt = nowMs;
    s.queue.length = 0;
    s.lastAcceptedSeq = 0;
    s.lastProcessedSeq = 0;
    s.budget = this.opts.budgetStart;
    s.stallTicks = 0;
    s.overBudgetSince = null;
    s.lastOverBudgetAt = 0;
    s.lastBudgetViolationAt = 0;
  }

  /** Vào LOADING (portal, respawn): bỏ hàng đợi, ngân sách về mức đầu; bucket và seq giữ nguyên (thuộc socket). */
  resetForLoading(s: InputState): void {
    s.queue.length = 0;
    s.budget = this.opts.budgetStart;
    s.stallTicks = 0;
    s.overBudgetSince = null;
  }

  /** Lớp 1 (bước 3 của inbound pipeline). */
  takeToken(s: InputState, nowMs: number): boolean {
    return takeBucketToken(s.bucket, this.opts.bucketCapacity, this.opts.inputMaxPerSec, nowMs);
  }

  retryAfterMs(s: InputState): number {
    return msUntilToken(s.bucket, this.opts.inputMaxPerSec);
  }

  /** Luật nghiệp vụ của `move:input` sau cổng D-29, bucket và zod (PROTOCOL.md mục 7.2 `onMoveInput`). */
  accept(s: InputState, seq: number, rawButtons: number): AcceptResult {
    if (seq <= s.lastAcceptedSeq) return { code: 'SEQ_INVALID', droppedOldest: false, active: false };
    s.lastAcceptedSeq = seq;
    let droppedOldest = false;
    while (s.queue.length >= this.opts.queueMax) {
      const oldest = s.queue.shift();
      if (oldest === undefined) break;
      s.lastProcessedSeq = Math.max(s.lastProcessedSeq, oldest[0]);
      droppedOldest = true;
    }
    const buttons = rawButtons & BUTTONS_PHASE1_MASK;
    s.queue.push([seq, buttons]);
    return { code: null, droppedOldest, active: buttons !== 0 };
  }

  /** Lớp 2, mỗi tick cho entity ACTIVE có `readyReceived` (ARCHITECTURE.md mục 8.2 bước 2a). */
  processTick(s: InputState, phys: PlayerPhysicsState, grid: CollisionGrid, nowMs: number): TickStepResult {
    const o = this.opts;
    s.budget = Math.min(o.budgetMax, s.budget + 1);
    let next = phys;
    let steps = 0;
    let consumed = 0;
    let overBudget = false;
    if (s.queue.length === 0) {
      s.stallTicks += 1;
      if (s.stallTicks > o.stallMaxTicks) {
        next = stepPlayer(next, 0, grid, TICK_SEC);
        s.budget -= 1;
        steps += 1;
      }
    } else {
      s.stallTicks = 0;
      while (consumed < o.maxInputsPerTick) {
        const input = s.queue.shift();
        if (input === undefined) break;
        consumed += 1;
        s.lastProcessedSeq = input[0];
        if (s.budget < 1) {
          overBudget = true;
          continue;
        }
        next = stepPlayer(next, input[1], grid, TICK_SEC);
        s.budget -= 1;
        steps += 1;
      }
    }
    return { phys: next, violation: this.trackOverBudget(s, overBudget, nowMs), steps, consumed };
  }

  /** LINKDEAD hoặc ACTIVE chưa có `map:ready`: input trung tính, không tính ngân sách, không đọc hàng đợi. */
  stepUnbudgeted(phys: PlayerPhysicsState, grid: CollisionGrid): PlayerPhysicsState {
    return stepPlayer(phys, 0, grid, TICK_SEC);
  }

  /** Scheduler bỏ k tick (ARCHITECTURE.md mục 8.3): cộng k ngân sách, trần budgetMax. */
  onSkip(s: InputState, skippedTicks: number): void {
    if (skippedTicks <= 0) return;
    s.budget = Math.min(this.opts.budgetMax, s.budget + skippedTicks);
  }

  /** Chuỗi vượt ngân sách: đứt sau `overBudgetGapMs` không bỏ; dài hơn `overBudgetGraceMs` → vi phạm, ≤ 1 lần/giây. */
  private trackOverBudget(s: InputState, overBudget: boolean, nowMs: number): 'INPUT_OVER_BUDGET' | null {
    const o = this.opts;
    if (s.overBudgetSince !== null && nowMs - s.lastOverBudgetAt > o.overBudgetGapMs) s.overBudgetSince = null;
    if (!overBudget) return null;
    if (s.overBudgetSince === null) s.overBudgetSince = nowMs;
    s.lastOverBudgetAt = nowMs;
    if (
      nowMs - s.overBudgetSince > o.overBudgetGraceMs &&
      nowMs - s.lastBudgetViolationAt >= o.violationMinIntervalMs
    ) {
      s.lastBudgetViolationAt = nowMs;
      return 'INPUT_OVER_BUDGET';
    }
    return null;
  }
}

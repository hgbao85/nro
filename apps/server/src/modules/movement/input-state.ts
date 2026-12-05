// Trạng thái input của một entity (PROTOCOL.md mục 7.2, D-35). `bucket` (lớp 1) thuộc socket: đặt lại khi gắn socket,
// giữ nguyên khi vào LOADING; phần còn lại (lớp 2) đặt lại cả khi gắn socket lẫn khi vào LOADING.
import type { TokenBucketState } from './token-bucket';

export interface InputState {
  /** Lớp 1: token bucket chống spam của socket. */
  bucket: TokenBucketState;
  /** Hàng đợi `[seq, buttons đã mask]`, tối đa `queueMax` phần tử, seq tăng ngặt. */
  queue: Array<[seq: number, buttons: number]>;
  lastAcceptedSeq: number;
  /** = `ackSeq` của snapshot: seq lớn nhất đã step hoặc bị bỏ (vượt ngân sách, tràn hàng đợi). */
  lastProcessedSeq: number;
  /** Ngân sách thời gian di chuyển (số bước), 0..budgetMax. */
  budget: number;
  /** Số tick liên tiếp không có input. */
  stallTicks: number;
  /** Đầu chuỗi bỏ input vì vượt ngân sách (ms đơn điệu), null khi không có chuỗi. */
  overBudgetSince: number | null;
  lastOverBudgetAt: number;
  lastBudgetViolationAt: number;
}

/** Trạng thái ngay sau khi gắn socket (PROTOCOL.md mục 7.2 "Đặt lại trạng thái", gạch đầu dòng thứ nhất). */
export function createInputState(capacity: number, budgetStart: number, nowMs: number): InputState {
  return {
    bucket: { tokens: capacity, updatedAt: nowMs },
    queue: [],
    lastAcceptedSeq: 0,
    lastProcessedSeq: 0,
    budget: budgetStart,
    stallTicks: 0,
    overBudgetSince: null,
    lastOverBudgetAt: 0,
    lastBudgetViolationAt: 0,
  };
}

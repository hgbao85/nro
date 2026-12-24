// Kết quả mong đợi của NT1-30 cắt mạng thật theo độ dài cắt D (QA-P1-16; D-26, D-55; PROTOCOL.md mục 1.4), dùng
// chung cho e2e/network-cut.spec.ts và phần mô tả của nó: mọi lần thử bắt đầu trong lúc cắt hỏng ngay (ws-control
// `refuse()`), lần thử đầu tiên bắt đầu từ lúc hết cắt trở đi nối được. Lịch D-55 khi mỗi lần hỏng ngay, tính từ lúc
// client phát hiện mất kết nối t0: lần 1–4 bắt đầu lúc t0 + 1–1,5; 3–3,5; 5,5–6; 8–8,5 s, lần 5 trở đi 12–15 s sau
// lần trước (lần 5: 20–23,5 s). So với lúc cắt, mọi lần thử còn trễ thêm độ trôi δ = độ trễ phát hiện (t0 − lúc cắt) +
// hẹn giờ trễ; e2e đo được δ tới khoảng 220 ms khi máy chạy 2 worker (A-387). Biên dưới đây có lề `DRIFT_MARGIN_MS`
// cho δ; đây là cách phân loại của ma trận tuỳ chọn, không phải ngưỡng của gate.
// - D ≤ 5 000 ms → 'resume': lần 3 bắt đầu ≥ 5,5 s sau lúc cắt, luôn sau khi hết cắt, nên lần nối được là lần 2 hoặc
//   3, bắt đầu chậm nhất 6 s + δ: còn khoảng 4 s − δ cho handshake trước grace 10 s → `resumed: true`.
// - D ≥ 9 000 ms → 'reload': cả 4 lần theo mốc bắt đầu trước khi hết cắt (lần cuối chậm nhất 8,5 s + δ, lề 0,5 s);
//   lần nối được là lần 5, khoảng 20–23,5 s sau khi cắt, sau grace → `resumed: false`, nạp vị trí từ DB (lệch ≤ 32 px).
// - 5 000 < D < 9 000 → 'record', chỉ ghi lại: lần nối được có thể là lần 4 (8–8,5 s + δ), chỉ còn 1,5 s − δ cho
//   handshake trước grace, nên trên máy bận (handshake tới 2,6 s) lượt đúng thiết kế vẫn có thể không resume; quanh
//   8–9 s kết quả còn tuỳ độ lệch ngẫu nhiên của lần 4 và δ.
import { sharedNet } from './shared';

const { RECONNECT_DELAY_MAX_MS, RECONNECT_GRACE_SLOTS_MS, RECONNECT_RANDOMIZATION_FACTOR, RECONNECT_SLOT_JITTER_MS } =
  sharedNet;

export type CutExpectation = 'resume' | 'reload' | 'record';

/** Lề cho độ trôi δ (độ trễ phát hiện + hẹn giờ trễ, đo được tới khoảng 220 ms): một lần thử bắt đầu muộn nhất ở mép
 * trên cửa sổ danh nghĩa + lề này. */
export const DRIFT_MARGIN_MS = 500;
/** Cắt ngắn hơn hoặc bằng: chắc chắn resume (lần nối được là lần ≤ 3, nếu server xử lý handshake trong khoảng 4 s). */
export const CUT_RESUME_MAX_MS = 5_000;
/** Cắt dài hơn hoặc bằng: chắc chắn mọi lần theo mốc bị từ chối, nối lại sau grace (8,5 s + lề). */
export const CUT_RELOAD_MIN_MS = 9_000;

/** Độ dài cắt hợp lệ của `DW_CUT_MATRIX` (ms). */
const CUT_MIN_MS = 500;
const CUT_MAX_MS = 60_000;

export function cutExpectation(cutMs: number): CutExpectation {
  if (cutMs <= CUT_RESUME_MAX_MS) return 'resume';
  if (cutMs >= CUT_RELOAD_MIN_MS) return 'reload';
  return 'record';
}

/** Khoảng bắt đầu danh nghĩa [lo, hi) (ms sau t0, chưa gồm δ) của lần thử thứ n (từ 0) khi mọi lần trước hỏng ngay. */
function attemptWindow(n: number): { lo: number; hi: number } {
  const slot = RECONNECT_GRACE_SLOTS_MS[n];
  if (slot !== undefined) return { lo: slot, hi: slot + RECONNECT_SLOT_JITTER_MS };
  const prev = attemptWindow(n - 1);
  return {
    lo: prev.lo + RECONNECT_DELAY_MAX_MS,
    hi: prev.hi + RECONNECT_DELAY_MAX_MS * (1 + RECONNECT_RANDOMIZATION_FACTOR),
  };
}

/** Số lần thử đầu tiên chắc chắn bị từ chối: bắt đầu muộn nhất (mép trên + lề δ) vẫn trước lúc hết cắt. */
export function guaranteedRefusals(cutMs: number): number {
  let n = 0;
  while (attemptWindow(n).hi + DRIFT_MARGIN_MS <= cutMs) n += 1;
  return n;
}

export interface SuccessWindow {
  /** Lần thử (đếm từ 1) sớm nhất / muộn nhất có thể là lần nối được. */
  readonly firstAttempt: number;
  readonly lastAttempt: number;
  /** Lần nối được bắt đầu trong [fromMs, toMs) sau lúc cắt (danh nghĩa: chưa gồm δ và handshake). */
  readonly fromMs: number;
  readonly toMs: number;
}

/**
 * Lần thử nối được theo lịch D-55 khi cắt `cutMs`: sớm nhất là lần đầu không chắc chắn bị từ chối
 * (`guaranteedRefusals`), muộn nhất là lần đầu bắt đầu từ lúc hết cắt trở đi ngay cả khi δ = 0.
 */
export function expectedSuccessWindow(cutMs: number): SuccessWindow {
  const first = guaranteedRefusals(cutMs);
  let last = first;
  while (attemptWindow(last).lo < cutMs) last += 1;
  return {
    firstAttempt: first + 1,
    lastAttempt: last + 1,
    fromMs: Math.max(attemptWindow(first).lo, cutMs),
    toMs: attemptWindow(last).hi,
  };
}

/**
 * Độ dài cắt của ma trận tuỳ chọn: biến `DW_CUT_MATRIX` (danh sách ms cách nhau dấu phẩy, ví dụ '3000,5000,7000,9000';
 * rỗng = không có ma trận). Giá trị sai → dừng với thông báo nêu tên biến.
 */
export function cutMatrix(): number[] {
  const raw = process.env.DW_CUT_MATRIX?.trim();
  if (raw === undefined || raw === '') return [];
  return raw.split(',').map((part) => {
    const text = part.trim();
    const ms = Number(text);
    if (!/^\d+$/.test(text) || ms < CUT_MIN_MS || ms > CUT_MAX_MS) {
      throw new Error(
        `DW_CUT_MATRIX="${raw}" không hợp lệ (số nguyên ms ${CUT_MIN_MS}–${CUT_MAX_MS}, cách nhau dấu phẩy)`,
      );
    }
    return ms;
  });
}

// Bảng EXP tạm GĐ1 (D-37, chốt lại ở GĐ2): ngưỡng EXP tích luỹ để đạt cấp n là 50 × n × (n − 1).
// Server (tính level khi exp đổi) và HUD (thanh EXP) dùng chung một nguồn; ý nghĩa expToNext theo PROTOCOL.md mục 5.13.

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 100;
export const EXP_THRESHOLD_FACTOR = 50n;

/** EXP tích luỹ cần để đạt cấp `level` (1..MAX_LEVEL): cấp 1 = 0, cấp 2 = 100, cấp 3 = 300, cấp 100 = 495000. */
export function expThreshold(level: number): bigint {
  if (!Number.isInteger(level) || level < MIN_LEVEL || level > MAX_LEVEL) {
    throw new RangeError(`level ngoài ${MIN_LEVEL}..${MAX_LEVEL}: ${level}`);
  }
  const n = BigInt(level);
  return EXP_THRESHOLD_FACTOR * n * (n - 1n);
}

const THRESHOLDS: readonly bigint[] = Array.from({ length: MAX_LEVEL }, (_, i) => expThreshold(i + 1));

/** Cấp n lớn nhất (≤ MAX_LEVEL) có expThreshold(n) ≤ exp; exp âm coi như 0 (DATABASE.md mục 4.2). */
export function levelForExp(exp: bigint): number {
  let lo = 0; // chỉ số trong THRESHOLDS, luôn thoả THRESHOLDS[lo] ≤ max(exp, 0)
  let hi = MAX_LEVEL - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((THRESHOLDS[mid] ?? 0n) <= exp) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Giá trị `expToNext` của `player:stats`: expThreshold(level + 1); ở cấp tối đa không còn cấp sau nên trả chính `exp`. */
export function expToNextForExp(exp: bigint): bigint {
  const level = levelForExp(exp);
  return level >= MAX_LEVEL ? exp : expThreshold(level + 1);
}

export interface Progression {
  level: number;
  expToNext: bigint;
}

export function progressionForExp(exp: bigint): Progression {
  return { level: levelForExp(exp), expToNext: expToNextForExp(exp) };
}

/**
 * Tỉ lệ thanh `hud-exp-bar` = (exp − expThreshold(level)) / (expToNext − expThreshold(level)), kẹp 0..1.
 * Ở cấp tối đa (hoặc mẫu số ≤ 0) thanh đầy (PROTOCOL.md mục 5.13). Đầu vào là các trường của `player:stats`.
 */
export function expBarRatio(level: number, exp: bigint, expToNext: bigint): number {
  if (!Number.isInteger(level) || level >= MAX_LEVEL) return 1;
  const base = expThreshold(Math.max(MIN_LEVEL, level));
  const span = expToNext - base;
  if (span <= 0n) return 1;
  const done = exp - base;
  if (done <= 0n) return 0;
  if (done >= span) return 1;
  return Number((done * 1_000_000n) / span) / 1_000_000;
}

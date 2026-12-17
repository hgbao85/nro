// RNG có seed cho bot (P1-53): mulberry32, mỗi bot một luồng riêng lấy từ `mixSeed(seed, botIndex)` để cùng `--seed`
// cho cùng chuỗi hành vi ở mọi lượt chạy (thứ tự gói tới server vẫn phụ thuộc mạng và bộ hẹn giờ).

export interface Rng {
  /** Số thực trong [0, 1). */
  next(): number;
  /** Số nguyên trong [min, max] (cả hai đầu). */
  int(min: number, max: number): number;
  /** Số thực trong [min, max). */
  range(min: number, max: number): number;
  /** true với xác suất p. */
  chance(p: number): boolean;
}

/** Trộn seed chung với chỉ số bot thành seed uint32 riêng (bước trộn của splitmix32). */
export function mixSeed(seed: number, index: number): number {
  let z = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    range: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
  };
}

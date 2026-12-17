// FPS và số người chơi trong tầm nhìn của trình duyệt quan sát (NT1-37, NT1-38). Mỗi giây trình quan sát đọc
// `__DW_DEBUG__.frame` (tăng 1 mỗi frame vẽ) cùng `performance.now()` của trang; FPS của cửa sổ = Δframe × 1000 / Δt.
// Luật đạt: MỌI cửa sổ 1 s ≥ ngưỡng (cùng luật NT1-23 (c)); báo cáo thêm min, p05, trung bình.
import { PLAYER_HITBOX_H, PLAYER_HITBOX_W } from '@dw/shared';
import { summarize, type Summary } from './stats';

export interface FrameSample {
  /** `__DW_DEBUG__.frame`. */
  frame: number;
  /** `performance.now()` của trang lúc đọc (ms). */
  t: number;
}

/** Khoảng giữa hai lần đọc dài hơn mức này (ms) thì ghi là quãng lấy mẫu bị trễ (cửa sổ vẫn được tính). */
export const SAMPLE_GAP_MS = 1500;

export interface FpsWindows {
  values: number[];
  /** Cặp mẫu có frame giảm (cảnh dựng lại): bỏ, không tính cửa sổ. */
  resets: number;
  /** Cửa sổ dài hơn SAMPLE_GAP_MS. */
  gaps: number;
}

export function fpsWindows(samples: readonly FrameSample[]): FpsWindows {
  const values: number[] = [];
  let resets = 0;
  let gaps = 0;
  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    if (a === undefined || b === undefined) continue;
    const dt = b.t - a.t;
    const df = b.frame - a.frame;
    if (dt <= 0) continue;
    if (df < 0) {
      resets += 1;
      continue;
    }
    if (dt > SAMPLE_GAP_MS) gaps += 1;
    values.push((df * 1000) / dt); // không làm tròn: 54,96 phải trượt ngưỡng 55
  }
  return { values, resets, gaps };
}

export interface FpsSummary extends Summary {
  threshold: number;
  /** Số cửa sổ dưới ngưỡng. */
  below: number;
  resets: number;
  gaps: number;
  /** Mọi cửa sổ ≥ ngưỡng (và có ít nhất một cửa sổ). */
  pass: boolean;
}

export function summarizeFps(samples: readonly FrameSample[], threshold: number): FpsSummary {
  const w = fpsWindows(samples);
  const below = w.values.filter((v) => v < threshold).length;
  return {
    ...summarize(w.values),
    threshold,
    below,
    resets: w.resets,
    gaps: w.gaps,
    pass: w.values.length > 0 && below === 0,
  };
}

export interface CameraRect {
  scrollX: number;
  scrollY: number;
  viewW: number;
  viewH: number;
}

/**
 * Số người chơi có hitbox (gốc ở giữa đáy chân, PLAYER_HITBOX_W × PLAYER_HITBOX_H) giao với khung camera (toạ độ
 * thế giới). `positions` = vị trí đang vẽ của người chơi khác.
 */
export function countInView(positions: readonly (readonly [number, number])[], camera: CameraRect): number {
  const left = camera.scrollX;
  const right = camera.scrollX + camera.viewW;
  const top = camera.scrollY;
  const bottom = camera.scrollY + camera.viewH;
  let n = 0;
  for (const [x, y] of positions) {
    const overlapX = x + PLAYER_HITBOX_W / 2 > left && x - PLAYER_HITBOX_W / 2 < right;
    const overlapY = y > top && y - PLAYER_HITBOX_H < bottom;
    if (overlapX && overlapY) n += 1;
  }
  return n;
}

// Vòng thời điểm của các frame vẽ gần nhất cho chi tiết vi phạm FPS của `__DW_DEBUG__.smoothness` (chỉ ở dev, chỉ báo
// cáo, QA-P1-18): mỗi frame chỉ ghi một số vào mảng cấp sẵn (không cấp phát); trung vị khoảng cách frame của một quãng
// chỉ được tính khi có vi phạm. Dung lượng mặc định 1 024 frame: đủ 3 s (cửa sổ 1 s + 2 s trước đó) ở 240 Hz.
import type { DwDebugFramePace } from '../debug/debug-types';

export const FRAME_TIMELINE_CAPACITY = 1_024;

export class FrameTimeline {
  private readonly times: Float64Array;
  private pushed = 0;

  constructor(capacity: number = FRAME_TIMELINE_CAPACITY) {
    this.times = new Float64Array(Math.max(2, capacity));
  }

  /** Ghi `now` của một frame vẽ (tăng dần). */
  push(now: number): void {
    this.times[this.pushed % this.times.length] = now;
    this.pushed += 1;
  }

  /**
   * Trung vị khoảng cách giữa hai frame liên tiếp mà cả hai nằm trong [from, to] (frame đã trôi khỏi vòng không còn
   * được tính); `intervals` = số khoảng đã dùng.
   */
  pace(from: number, to: number): DwDebugFramePace {
    const cap = this.times.length;
    const first = Math.max(0, this.pushed - cap);
    const intervals: number[] = [];
    let prev: number | null = null;
    for (let i = first; i < this.pushed; i++) {
      const t = this.times[i % cap] ?? 0;
      if (t >= from && t <= to) {
        if (prev !== null) intervals.push(t - prev);
        prev = t;
      } else {
        prev = null;
      }
    }
    if (intervals.length === 0) return { medianMs: null, intervals: 0 };
    intervals.sort((a, b) => a - b);
    const mid = intervals.length >> 1;
    const hi = intervals[mid] ?? 0;
    const medianMs = intervals.length % 2 === 1 ? hi : ((intervals[mid - 1] ?? hi) + hi) / 2;
    return { medianMs, intervals: intervals.length };
  }
}

/** Cửa sổ FPS 1 s đang mở của D-01 (c): số frame tính FPS, khoảng trống dài nhất và `now` của frame kết thúc nó. */
export class FpsWindow {
  start: number | null = null;
  frames = 0;
  longestGapMs = 0;
  longestGapEndAt = 0;
  private prev = 0;

  /** Mở cửa sổ ở frame `now` (frame mở không tính vào FPS của cửa sổ). */
  open(now: number): void {
    this.start = now;
    this.frames = 0;
    this.prev = now;
    this.longestGapMs = 0;
    this.longestGapEndAt = now;
  }

  /** Bỏ cửa sổ đang mở (đặt lại đo): frame kế tiếp mở cửa sổ mới. */
  clear(): void {
    this.start = null;
    this.frames = 0;
  }

  /** Thêm một frame vào cửa sổ đang mở. */
  add(now: number): void {
    this.frames += 1;
    if (now - this.prev > this.longestGapMs) {
      this.longestGapMs = now - this.prev;
      this.longestGapEndAt = now;
    }
    this.prev = now;
  }
}

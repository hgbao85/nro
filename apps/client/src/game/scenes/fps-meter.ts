// Đếm số khung World thật sự được vẽ mỗi giây (`__DW_DEBUG__.fps`, NT1-37). `game.loop.actualFps` của Phaser đếm cả
// các lượt rAF mà FramePacer bỏ qua (A-271) nên không dùng được.

/** Cửa sổ đo 1 s; lần đầu trả 0 cho tới khi đủ một cửa sổ. */
export class FpsMeter {
  private windowStart: number | null = null;
  private frames = 0;
  private value = 0;

  constructor(private readonly windowMs = 1_000) {}

  /** Gọi một lần mỗi khung với `performance.now()`; trả số khung/giây của cửa sổ gần nhất đã đủ. */
  frame(now: number): number {
    if (this.windowStart === null) {
      this.windowStart = now;
      return this.value;
    }
    this.frames += 1;
    const elapsed = now - this.windowStart;
    if (elapsed >= this.windowMs) {
      this.value = (this.frames * 1_000) / elapsed;
      this.frames = 0;
      this.windowStart = now;
    }
    return this.value;
  }
}

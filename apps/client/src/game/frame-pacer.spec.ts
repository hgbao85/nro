// A-271: nhịp vẽ theo tần số làm tươi. Mô phỏng 10 s lượt rAF có dao động nhỏ (±0,3 ms, giả ngẫu nhiên cố định) ở các
// tần số phổ biến: không tần số nào dưới 57 khung/giây, 60–100 Hz vẽ mọi khung, khoảng cách giữa hai khung vẽ đều.
import { describe, expect, it } from 'vitest';
import { FramePacer, installFramePacer, strideFor } from './frame-pacer';

/** Dãy giả ngẫu nhiên cố định trong [-1, 1). */
function jitter(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0;
    return s / 2 ** 31 - 1;
  };
}

interface Run {
  fps: number;
  /** Số lượt rAF giữa hai khung vẽ liên tiếp (sau giai đoạn khởi động). */
  gaps: Set<number>;
  totalDelta: number;
  totalTime: number;
}

function simulate(hz: number, seconds = 10, jitterMs = 0.3): Run {
  const pacer = new FramePacer();
  const next = jitter(hz);
  const period = 1_000 / hz;
  const frames = Math.round(hz * seconds);
  let drawn = 0;
  let totalDelta = 0;
  let totalTime = 0;
  let sinceDraw = 0;
  const gaps = new Set<number>();
  for (let i = 0; i < frames; i += 1) {
    const delta = period + next() * jitterMs;
    totalTime += delta;
    sinceDraw += 1;
    const out = pacer.frame(delta);
    if (out === null) continue;
    drawn += 1;
    totalDelta += out;
    if (i > 60) gaps.add(sinceDraw);
    sinceDraw = 0;
  }
  return { fps: drawn / seconds, gaps, totalDelta, totalTime };
}

describe('strideFor', () => {
  it.each([
    [60, 1],
    [75, 1],
    [90, 1],
    [100, 1],
    [110, 1],
    [111, 2],
    [120, 2],
    [144, 2],
    [165, 2],
    [180, 3],
    [240, 4],
    [360, 6],
  ])('%i Hz → mỗi %i lượt rAF vẽ một khung', (hz, stride) => {
    expect(strideFor(1_000 / hz)).toBe(stride);
  });

  it('khoảng không hợp lệ → 1', () => {
    expect(strideFor(0)).toBe(1);
    expect(strideFor(Number.NaN)).toBe(1);
  });

  it('trễ (hysteresis): đang 4 thì 230 Hz vẫn 4, 220 Hz mới về 3; đang 1 thì 112 Hz vẫn 1, 114 Hz lên 2', () => {
    expect(strideFor(1_000 / 230)).toBe(3);
    expect(strideFor(1_000 / 230, 4)).toBe(4);
    expect(strideFor(1_000 / 220, 4)).toBe(3);
    expect(strideFor(1_000 / 112, 1)).toBe(1);
    expect(strideFor(1_000 / 114, 1)).toBe(2);
    expect(strideFor(1_000 / 109, 2)).toBe(2);
    expect(strideFor(1_000 / 107, 2)).toBe(1);
  });
});

describe('FramePacer', () => {
  it.each([
    [60, 60],
    [72, 72],
    [75, 75],
    [90, 90],
    [100, 100],
    [120, 60],
    [144, 72],
    [165, 82.5],
    [240, 60],
  ])('%i Hz → ≈ %d khung/giây, nhịp đều, không mất thời gian', (hz, expected) => {
    const run = simulate(hz);
    expect(run.fps).toBeGreaterThanOrEqual(57);
    expect(Math.abs(run.fps - expected)).toBeLessThanOrEqual(expected * 0.02);
    expect(run.gaps.size).toBe(1);
    expect(run.totalTime - run.totalDelta).toBeLessThan((1_000 / hz) * 4); // chỉ còn phần chưa tới khung vẽ cuối
  });

  it('máy quá tải ở màn 120 Hz (rAF thưa còn ≈ 40 Hz) → vẽ mọi lượt', () => {
    const pacer = new FramePacer();
    for (let i = 0; i < 40; i += 1) pacer.frame(1_000 / 120);
    expect(pacer.currentStride).toBe(2);
    for (let i = 0; i < 40; i += 1) pacer.frame(25);
    expect(pacer.currentStride).toBe(1);
    expect(pacer.frame(25)).toBe(25);
  });

  it('khoảng rAF rất dài (tab ẩn rồi hiện lại) không làm đổi ước lượng nhưng vẫn được cộng vào delta', () => {
    const pacer = new FramePacer();
    for (let i = 0; i < 40; i += 1) pacer.frame(1_000 / 120);
    const before = pacer.currentStride;
    const a = pacer.frame(5_000);
    const b = pacer.frame(1_000 / 120);
    expect(pacer.currentStride).toBe(before);
    expect((a ?? 0) + (b ?? 0)).toBeCloseTo(5_000 + 1_000 / 120, 6);
  });
});

describe('installFramePacer', () => {
  it('lượt bị bỏ không gọi step gốc; lượt vẽ nhận delta cộng dồn', () => {
    const calls: Array<[number, number]> = [];
    const game = {
      step(time: number, delta: number): void {
        calls.push([time, delta]);
      },
    };
    installFramePacer(game, new FramePacer());
    let t = 0;
    for (let i = 0; i < 40; i += 1) {
      t += 1_000 / 120;
      game.step(t, 1_000 / 120);
    }
    calls.length = 0;
    for (let i = 0; i < 4; i += 1) {
      t += 1_000 / 120;
      game.step(t, 1_000 / 120);
    }
    expect(calls).toHaveLength(2);
    for (const [, delta] of calls) expect(delta).toBeCloseTo(1_000 / 60, 6);
  });
});

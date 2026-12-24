// D-54 (PROTOCOL.md mục 7.4), RC1–RC13: RenderClock với đích giả tuyến tính T(t) = t/50 − 2 + lệch. Snapshot k tới hạn
// lúc 50k, áp dụng lúc max(50k + trễ, lúc của snapshot trước); mẫu D-49 = (tick − R) × 50 đọc ngay sau khi ghi nhận,
// cùng `now` (net/testing/render-clock-harness.ts). Số kỳ vọng tính tay theo luật tốc độ: sàn 0,5, hãm từ 0,7 ở tốc độ
// 0,5, trần 2,5, bám đích 1,5/0,5, bỏ qua đích lệch quá 4 tick.
import { RENDER_CLOCK_CATCHUP_RATE, RENDER_CLOCK_CEIL_TICKS, RENDER_CLOCK_FLOOR_TICKS, TICK_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { createRng } from '../game/assets/procedural/prng';
import { RenderClock } from './render-clock';
import {
  arrivals,
  bunch,
  FIRST_TICK,
  play,
  RenderClockHarness as Harness,
  type NoteRecord,
} from './testing/render-clock-harness';

const TOL = 1e-9;

function expectDelaysInBand(h: Harness): void {
  for (const d of h.delays.values()) {
    expect(d).toBeGreaterThanOrEqual(75 - TOL);
    expect(d).toBeLessThanOrEqual(125 + TOL);
  }
}

describe('RenderClock (D-54)', () => {
  it('RC1 ổn định, trễ 0–15 ms: R ≡ T, mẫu = 100 − trễ, không nhảy, không hãm, không đứng', () => {
    const rng = createRng(1);
    const late = new Map<number, number>();
    const list = arrivals(120, (tick) => {
      const l = 15 * rng();
      late.set(tick, l);
      return l;
    });
    const frames: number[] = [];
    // Đến hạn của snapshot cuối (sau đó hết dữ liệu, R phải hãm nên không còn bằng T).
    for (let t = FIRST_TICK * TICK_MS; t < (FIRST_TICK + 119) * TICK_MS; t += 16.67) frames.push(t);
    let maxDiff = 0;
    const h = new Harness();
    play(h, list, {
      frames,
      onFrame: (now, r) => {
        maxDiff = Math.max(maxDiff, Math.abs(r - h.target(now)));
      },
    });
    expect(maxDiff).toBeCloseTo(0, 9);
    for (const [tick, l] of late) expect(h.delay(tick)).toBeCloseTo(100 - l, 9);
    expect(h.clock.stats()).toEqual({ jumps: 0, jumpMaxTicks: 0, holds: 0, holdMs: 0, brakeMs: 0, anchors: 1 });
  });

  it.each([
    { late: 10, expected: 90 },
    { late: 20, expected: 82.5 },
    { late: 30, expected: 77.5 },
    { late: 35, expected: 75 },
    { late: 40, expected: 75 },
    { late: 60, expected: 75 },
    { late: 100, expected: 75 },
    { late: 140, expected: 75 },
    { late: 200, expected: 75 },
    { late: 500, expected: 75 },
  ])('RC2 một snapshot trễ $late ms → $expected ms; snapshot sau ≤ 125 ms', ({ late, expected }) => {
    const h = play(
      new Harness(),
      arrivals(40, (tick) => (tick === 110 ? late : 5)),
    );
    expect(h.delay(110)).toBeCloseTo(expected, 9);
    expect(h.delay(111)).toBeLessThanOrEqual(125 + TOL);
    expectDelaysInBand(h);
    if (late <= 60) expect(h.clock.stats().jumps).toBe(0);
  });

  it('RC2 bộ đếm: trễ 20 ms → hãm 5 ms; trễ 100 ms → hãm 20 ms rồi đứng ở sàn 1 lần, 65 ms', () => {
    const light = play(
      new Harness(),
      arrivals(40, (tick) => (tick === 110 ? 20 : 5)),
    ).clock.stats();
    expect(light).toMatchObject({ holds: 0, holdMs: 0 });
    expect(light.brakeMs).toBeCloseTo(5, 9);
    const heavy = play(
      new Harness(),
      arrivals(40, (tick) => (tick === 110 ? 100 : 5)),
    ).clock.stats();
    expect(heavy.holds).toBe(1);
    expect(heavy.holdMs).toBeCloseTo(65, 9);
    expect(heavy.brakeMs).toBeCloseTo(20, 9);
  });

  it.each([50, 60, 75])('RC3 cặp dồn sau nghẽn %s ms: đúng 75 và 125, không nhảy trong cặp', (stall) => {
    const h = play(
      new Harness(),
      bunch(
        arrivals(30, () => 5),
        110,
        111,
        110 * TICK_MS + stall,
      ),
    );
    expect(h.delay(110)).toBeCloseTo(75, 9);
    expect(h.delay(111)).toBeCloseTo(125, 9);
    expectDelaysInBand(h);
    // 75 ms: snapshot 112 tới chỉ 30 ms sau cặp, lúc R còn đang bắt kịp → nhảy 0,1 tick ở 112, không phải trong cặp
    // (giới hạn 7 của PROTOCOL.md mục 7.4 phần 5: nghẽn dài hơn khoảng 72 ms, tới khoảng 0,85 tick gần 100 ms).
    expect(h.jumpSizes()).toEqual(stall <= 60 ? [] : [expect.closeTo(0.1, 9)]);
  });

  it.each([3, 4, 5, 10])('RC4 cụm %s snapshot dồn: 75 rồi 125; nhảy n − 2 lần, mỗi lần đúng 1 tick', (n) => {
    const last = 110 + n - 1;
    const h = play(
      new Harness(),
      bunch(
        arrivals(40, () => 5),
        110,
        last,
        last * TICK_MS + 5,
      ),
    );
    expect(h.delay(110)).toBeCloseTo(75, 9);
    for (let tick = 111; tick <= last; tick += 1) expect(h.delay(tick)).toBeCloseTo(125, 9);
    expect(h.jumpSizes()).toEqual(Array.from({ length: n - 2 }, () => 1));
    expect(h.clock.stats()).toMatchObject({ jumps: n - 2, jumpMaxTicks: 1, holds: 1 });
  });

  it('RC5 chuỗi trễ 30/42/43 ms (lượt 18 của báo cáo): 77,5; 75; 75; rồi 107', () => {
    const late = new Map([
      [110, 30],
      [111, 42],
      [112, 43],
    ]);
    const h = play(
      new Harness(),
      arrivals(30, (tick) => late.get(tick) ?? 5),
    );
    expect([110, 111, 112, 113].map((tick) => h.delay(tick))).toEqual([
      expect.closeTo(77.5, 9),
      expect.closeTo(75, 9),
      expect.closeTo(75, 9),
      expect.closeTo(107, 9),
    ]);
    expect(h.clock.stats().jumps).toBe(0);
  });

  it('RC6 trễ đều 40 ms: mọi mẫu 75 ms, kể cả snapshot neo', () => {
    const h = play(
      new Harness(),
      arrivals(60, () => 40),
    );
    expect(h.delays.size).toBe(60);
    for (const d of h.delays.values()) expect(d).toBeCloseTo(75, 9);
    expect(h.clock.stats().jumps).toBe(0);
  });

  it('RC7 thuộc tính, 200 chuỗi có seed (trễ 0–300 ms, cụm dồn, đích bước ±40 ms): I1, không lùi, bước', () => {
    const failures: string[] = [];
    let samples = 0;
    let jumps = 0;
    for (let seq = 0; seq < 200; seq += 1) {
      const rng = createRng(1_000 + seq);
      const h = new Harness((rng() - 0.5) * 0.4);
      const list = arrivals(60, () => {
        const u = rng();
        if (u < 0.7) return 15 * rng();
        return u < 0.9 ? 15 + 45 * rng() : 60 + 240 * rng();
      });
      const end = (FIRST_TICK + 62) * TICK_MS;
      const frames: number[] = [];
      for (let t = FIRST_TICK * TICK_MS + 20 * rng(); t < end; t += 16.67 + (rng() - 0.5) * 8) frames.push(t);
      const pongs: Array<{ at: number; bias: number }> = [];
      let bias = h.bias;
      for (let t = FIRST_TICK * TICK_MS + 500 * rng(); t < end; t += 300 + 700 * rng()) {
        bias += (rng() < 0.5 ? -1 : 1) * 0.8 * rng();
        pongs.push({ at: t, bias });
      }
      let lastR = Number.NaN;
      let lastAt = Number.NaN;
      let jumpSum = 0;
      const fail = (what: string, now: number, v: number): void => {
        if (failures.length < 5) failures.push(`chuỗi ${seq}: ${what} lúc ${now.toFixed(3)} (${v})`);
      };
      const outside = (g: number, low: number): boolean => g < low - TOL || g > RENDER_CLOCK_CEIL_TICKS + TOL;
      const observe = (now: number, r: number): void => {
        if (!h.clock.isAnchored) return;
        const g = h.clock.notedTick - r;
        if (outside(g, RENDER_CLOCK_FLOOR_TICKS)) fail('I1: g ngoài [sàn, trần]', now, g);
        if (Number.isFinite(lastR)) {
          if (r < lastR - TOL) fail('R lùi', now, r - lastR);
          const bound = (RENDER_CLOCK_CATCHUP_RATE * (now - lastAt)) / TICK_MS + jumpSum + TOL;
          if (r - lastR > bound) fail('bước vượt 1,5·Δt/50 + ΣJ', now, r - lastR - bound);
        }
        lastR = r;
        lastAt = now;
        jumpSum = 0;
      };
      const onNote = (n: NoteRecord): void => {
        const g = n.tick - n.after;
        if (n.after > n.before) jumpSum += n.after - n.before;
        if (outside(g, 1 + RENDER_CLOCK_FLOOR_TICKS)) fail('mẫu ngoài [75, 125]', n.now, g);
        samples += 1;
        observe(n.now, n.after);
      };
      play(h, list, { pongs, frames, onFrame: observe, onNote });
      jumps += h.clock.stats().jumps;
    }
    expect(failures).toEqual([]);
    expect(samples).toBe(200 * 60);
    expect(jumps).toBeGreaterThan(0); // có cụm dồn thật
  });

  it('RC8 đọc thuần: đọc mỗi 1 ms, mỗi 16,67 ms hay không đọc → R giống hệt ở mọi sự kiện', () => {
    const late = (tick: number): number => (tick % 9 === 0 ? 70 : 3 + (tick % 5) * 4);
    const list = bunch(arrivals(80, late), 140, 142, 142 * TICK_MS + 5);
    const pongs = [
      { at: 5_333, bias: 0.3 },
      { at: 6_111, bias: -0.5 },
      { at: 7_777, bias: 0 },
    ];
    const withFrames = (step: number | null): Harness => {
      const frames: number[] = [];
      if (step !== null) for (let t = FIRST_TICK * TICK_MS; t < (FIRST_TICK + 82) * TICK_MS; t += step) frames.push(t);
      return play(new Harness(), list, { pongs, frames });
    };
    const never = withFrames(null);
    expect(never.clock.stats().holds).toBeGreaterThan(0);
    expect(never.clock.stats().jumps).toBeGreaterThan(0);
    for (const step of [1, 16.67]) {
      const h = withFrames(step);
      expect(h.notes).toEqual(never.notes);
      expect(h.clock.stats()).toEqual(never.clock.stats());
    }
  });

  it('RC9 đích lệch −8 tick giữa chừng (ngoài ngưỡng tin): không nhảy, mẫu như khi không lệch', () => {
    const list = arrivals(120, (tick) => 5 + (tick % 7));
    const ref = play(new Harness(), list);
    const skewed = play(new Harness(), list, { pongs: [{ at: 150 * TICK_MS + 20, bias: -8 }] });
    expect(skewed.delays.size).toBe(ref.delays.size);
    for (const [tick, d] of ref.delays) expect(skewed.delay(tick)).toBeCloseTo(d, 9);
    expect(skewed.clock.stats()).toMatchObject({ jumps: 0, holds: 0 });
  });

  it.each([0.6, -0.6])('RC10 đích bước %s tick (±30 ms) lúc pong: không nhảy, mẫu trong [75, 125]', (step) => {
    for (let offset = 0; offset < TICK_MS; offset += 1) {
      const pongs = [{ at: 130 * TICK_MS + offset, bias: step }];
      const h = play(
        new Harness(),
        arrivals(60, () => 10),
        { pongs },
      );
      expect(h.clock.stats().jumps).toBe(0);
      expectDelaysInBand(h);
    }
  });

  it('RC11 neo ở snapshot đầu: chưa có đích → tick − 2; đích thấp → tick − 2,4; đích muộn → tick − 1,5', () => {
    const anchor = (target: number): number => {
      const clock = new RenderClock();
      expect(clock.read(5_000, target)).toBe(target); // chưa neo: đọc thẳng đích
      expect(clock.note(100, 5_000, target, target)).toBe(true);
      expect(clock.isAnchored).toBe(true);
      return clock.read(5_000, target);
    };
    expect(anchor(Number.NaN)).toBe(98);
    expect(anchor(90)).toBeCloseTo(97.6, 9);
    expect(anchor(99.9)).toBeCloseTo(98.5, 9);
    expect(anchor(98.2)).toBe(98.2);
  });

  it('RC12 tick cũ, trùng bị bỏ qua; đọc lùi không lùi R; reset bỏ neo, tick thấp hơn được nhận, bộ đếm giữ', () => {
    const h = play(
      new Harness(),
      arrivals(10, () => 5),
    ); // snapshot 100…109, cuối cùng lúc 5 455
    const at = 5_480;
    const r = h.read(at);
    expect(h.note(FIRST_TICK + 9, at)).toBe(false);
    expect(h.note(FIRST_TICK + 3, at)).toBe(false);
    expect(h.clock.note(Number.NaN, at, 0, 0)).toBe(false);
    expect(h.clock.note(FIRST_TICK + 10, Number.NaN, 0, 0)).toBe(false);
    expect(h.clock.notedTick).toBe(FIRST_TICK + 9);
    expect(h.read(at)).toBe(r);
    expect(h.read(5_400)).toBe(h.read(5_455)); // trước lần chốt cuối: trả R đã chốt
    h.clock.reset();
    expect(h.clock.isAnchored).toBe(false);
    expect(h.clock.notedTick).toBeNaN();
    expect(h.read(5_500)).toBe(h.target(5_500));
    expect(h.note(50, 5_500)).toBe(true);
    expect(h.clock.notedTick).toBe(50);
    expect(h.clock.stats().anchors).toBe(2);
  });

  it('RC13 giới hạn đã ghi: đích lệch −1,5 tick (trong ngưỡng tin) → nhảy tới trần ở mỗi snapshot', () => {
    const h = play(
      new Harness(-1.5),
      arrivals(120, () => 5),
    );
    expect(h.clock.stats().jumps).toBe(119);
    expect(h.clock.stats().jumpMaxTicks).toBeCloseTo(0.5, 9);
    expectDelaysInBand(h);
  });
});

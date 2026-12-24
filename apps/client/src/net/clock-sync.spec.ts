// PROTOCOL.md mục 7.3–7.4: mẫu tạm từ welcome, rtt nhỏ nhất trong 10 mẫu, bỏ mẫu hỏng, công thức tick, đích của đồng
// hồ vẽ (+2/−4 → lấy lại mốc theo mẫu mới nhất, xét lúc có sự kiện), pingMs = trung vị 5 mẫu thật gần nhất; nối
// RenderClock (D-54): ghi nhận snapshot, pong chốt trước khi đổi mẫu, welcome và resetRender bỏ neo.
import { CLOCK_SYNC_SAMPLES, INTERP_DELAY_MS, TICK_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { ClockSync } from './clock-sync';

/** Pong của ping gửi lúc `sentAt`, nhận lúc `sentAt + rtt`; server ở đúng giữa đường, giờ server = client + `skew`. */
function pong(clock: ClockSync, sentAt: number, rtt: number, skew = 1_000_000, tickAtZero = 0): boolean {
  const serverTime = sentAt + rtt / 2 + skew;
  const tick = tickAtZero + (sentAt + rtt / 2) / TICK_MS;
  return clock.onPong({ clientTime: sentAt, serverTime, tick }, sentAt + rtt);
}

/** Welcome + một pong rtt 10 ms: đích T(t) = t/50 − 2,1; snapshot `from`…`to` áp dụng lúc 50k + 5 (R ≡ T). */
function steadyClock(from: number, to: number): ClockSync {
  const clock = new ClockSync();
  clock.resetWithWelcome({ serverTime: 1_000_000, tick: 0 }, 0);
  pong(clock, 0, 10);
  for (let k = from; k <= to; k += 1) clock.noteSnapshot(k, k * TICK_MS + 5);
  return clock;
}

describe('ClockSync', () => {
  it('trước welcome: mọi ước lượng là NaN, pingMs null', () => {
    const clock = new ClockSync();
    expect(clock.serverTickNow(0)).toBeNaN();
    expect(clock.arrivalTick(0)).toBeNaN();
    expect(clock.targetTick(0)).toBeNaN();
    expect(clock.renderTick(0)).toBeNaN();
    expect(clock.serverNow(0)).toBeNaN();
    expect(clock.pingMs()).toBeNull();
    expect(clock.renderJumps()).toBe(0);
  });

  it('welcome tạo mẫu tạm rtt 0; pong thật đầu tiên thay mẫu tạm', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 5_000, tick: 100 }, 1_000);
    expect(clock.best()).toMatchObject({ rtt: 0, provisional: true });
    expect(clock.serverTickNow(1_050)).toBeCloseTo(101, 9); // 100 + 50 ms
    expect(clock.targetTick(1_050)).toBeCloseTo(99, 9); // đích theo mẫu tạm
    expect(clock.pingMs()).toBeNull();

    expect(pong(clock, 2_000, 80)).toBe(true);
    expect(clock.best()).toMatchObject({ rtt: 80, provisional: false });
    expect(clock.latest()?.provisional).toBe(false);
    expect(clock.pingMs()).toBe(80);
  });

  it('mẫu rtt âm, quá 10 s hoặc không hữu hạn bị bỏ', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    expect(clock.onPong({ clientTime: 500, serverTime: 1, tick: 1 }, 400)).toBe(false); // rtt −100
    expect(clock.onPong({ clientTime: 0, serverTime: 1, tick: 1 }, 10_001)).toBe(false);
    expect(clock.onPong({ clientTime: 0, serverTime: Number.NaN, tick: 1 }, 50)).toBe(false);
    expect(clock.best()?.provisional).toBe(true); // mẫu tạm vẫn còn
    expect(clock.pingMs()).toBeNull();
    expect(clock.onPong({ clientTime: 0, serverTime: 1, tick: 1 }, 10_000)).toBe(true); // đúng 10 s vẫn nhận
  });

  it('chọn rtt nhỏ nhất trong 10 mẫu gần nhất; mẫu cũ hơn bị đẩy ra', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    pong(clock, 0, 10); // nhỏ nhất, sẽ bị đẩy ra
    for (let i = 1; i <= CLOCK_SYNC_SAMPLES; i += 1) pong(clock, i * 2_000, 50 + i);
    expect(clock.best()?.rtt).toBe(51);
    pong(clock, 30_000, 40);
    expect(clock.best()?.rtt).toBe(40);
    expect(clock.latest()?.rtt).toBe(40);
  });

  it('công thức offset, serverTickNow, arrivalTick, targetTick; trước snapshot đầu renderTick = targetTick', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    // giờ server = client + 1 000 000; tick 0 tại client 0
    pong(clock, 1_000, 100);
    const best = clock.best();
    expect(best?.offset).toBeCloseTo(1_000_000, 9);
    expect(clock.serverNow(2_000)).toBeCloseTo(1_002_000, 9);
    const now = 3_000;
    expect(clock.serverTickNow(now)).toBeCloseTo(now / TICK_MS, 9); // 60
    expect(clock.arrivalTick(now)).toBeCloseTo(now / TICK_MS - 50 / TICK_MS, 9); // trừ rtt/2
    const target = clock.arrivalTick(now) - INTERP_DELAY_MS / TICK_MS;
    expect(clock.targetTick(now)).toBeCloseTo(target, 9);
    expect(clock.renderTick(now)).toBe(clock.targetTick(now)); // chưa neo: đọc thẳng đích
  });

  it('đích: mẫu tốt nhất vượt snapshot mới nhất quá 2 tick hoặc tụt quá 4 tick → theo mẫu mới nhất', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    pong(clock, 1_000, 20); // mẫu tốt nhất: tick 0 tại client 0
    pong(clock, 2_000, 200, 1_000_000, 30); // mẫu mới nhất: server vừa khởi động lại, tick lệch +30
    const now = 4_000;
    const fromBest = clock.arrivalTick(now) - 2;
    const fromLatest = 30 + now / TICK_MS - 100 / TICK_MS - 2;
    expect(clock.targetTick(now)).toBeCloseTo(fromBest, 9); // chưa có snapshot: mẫu tốt nhất
    const cases: ReadonlyArray<readonly [latest: number, expected: number]> = [
      [fromBest, fromBest], // trong cửa sổ
      [fromBest - 1.99, fromBest], // vượt chưa quá 2 tick: vẫn giữ
      [fromBest - 2.01, fromLatest], // vượt quá 2 tick
      [fromBest + 3.99, fromBest], // tụt chưa quá 4 tick: vẫn giữ
      [fromBest + 4.01, fromLatest], // tụt quá 4 tick
    ];
    for (const [latest, expected] of cases) {
      clock.resetRender();
      clock.noteSnapshot(latest, now); // chọn mẫu lúc ghi nhận snapshot
      expect({ latest, target: clock.targetTick(now) }).toEqual({ latest, target: expect.closeTo(expected, 9) });
    }
  });

  it('mẫu của đích chỉ chọn lại ở sự kiện: tuyến tính giữa hai sự kiện, pong chọn lại theo snapshot mới nhất', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    pong(clock, 1_000, 20);
    pong(clock, 2_000, 200, 1_000_000, 30);
    const now = 4_000;
    const latest = clock.arrivalTick(now) - 2 - 1.99;
    clock.noteSnapshot(latest, now);
    // 200 ms sau, đích theo mẫu tốt nhất đã vượt snapshot quá 2 tick nhưng chưa có sự kiện: vẫn tăng đúng 4 tick.
    expect(clock.targetTick(now + 200) - clock.targetTick(now)).toBeCloseTo(4, 9);
    pong(clock, 4_200, 300); // nhận lúc 4 500: chọn lại → mẫu mới nhất (rtt 300) thay mẫu tốt nhất
    expect(clock.best()?.rtt).toBe(20);
    expect(clock.targetTick(4_500)).toBeCloseTo(4_500 / TICK_MS - 300 / 2 / TICK_MS - 2, 9); // 85
  });

  it('pong chốt đồng hồ vẽ theo đích cũ rồi mới đổi mẫu', () => {
    const clock = steadyClock(3, 10);
    const at = 10 * TICK_MS + 30;
    const ref = clock.renderTick(at);
    expect(ref).toBeCloseTo(8.5, 9); // R ≡ T = at/50 − 2,1
    expect(pong(clock, at - 2, 2, 1_000_000, 0.6)).toBe(true); // mẫu tốt hơn, đích +0,58 tick
    expect(clock.targetTick(at)).toBeCloseTo(9.18, 9);
    expect(clock.renderTick(at)).toBe(ref); // không chốt trước thì R tại `at` đã tính theo đích mới (8,75)
    expect(clock.renderTick(at + 10)).toBeCloseTo(ref + (1.5 * 10) / TICK_MS, 9); // bắt kịp ở tốc độ 1,5
  });

  it('noteSnapshot: neo ở snapshot đầu, bỏ qua tick cũ; cụm dồn nhảy tới trần và tăng renderJumps', () => {
    const clock = steadyClock(3, 10);
    expect(clock.renderClockStats().anchors).toBe(1);
    const at = 10 * TICK_MS + 20;
    const before = clock.renderTick(at);
    clock.noteSnapshot(10, at);
    clock.noteSnapshot(9, at);
    expect(clock.renderTick(at)).toBe(before);
    expect(clock.renderJumps()).toBe(0);
    // Snapshot 11…14 dồn cùng lúc 50 × 14 + 5: tới 11 là 75 ms (đứng ở sàn), 12 là 125 ms, 13 và 14 nhảy 1 tick.
    const burst = 14 * TICK_MS + 5;
    const delays: number[] = [];
    for (let k = 11; k <= 14; k += 1) {
      clock.noteSnapshot(k, burst);
      delays.push((k - clock.renderTick(burst)) * TICK_MS);
    }
    expect(delays.map((d) => Math.round(d * 1e6) / 1e6)).toEqual([75, 125, 125, 125]);
    expect(clock.renderJumps()).toBe(2);
    expect(clock.renderClockStats()).toMatchObject({ jumps: 2, jumpMaxTicks: 1, holds: 1, anchors: 1 });
  });

  it('resetRender và welcome bỏ neo: đọc lại bằng đích, tick thấp hơn vẫn được ghi nhận, bộ đếm giữ nguyên', () => {
    const clock = steadyClock(3, 10);
    clock.resetRender();
    expect(clock.renderTick(600)).toBe(clock.targetTick(600));
    clock.noteSnapshot(5, 600);
    expect(clock.renderClockStats().anchors).toBe(2);
    expect(clock.renderTick(600)).not.toBe(clock.targetTick(600)); // đã neo: đích kẹp vào [5 − 2,4; 5 − 1,5]

    clock.resetWithWelcome({ serverTime: 2_000_000, tick: 40 }, 700);
    expect(clock.renderTick(750)).toBe(clock.targetTick(750));
    expect(clock.targetTick(750)).toBeCloseTo(39, 9);
    clock.noteSnapshot(3, 750);
    expect(clock.renderClockStats().anchors).toBe(3);
    expect(clock.renderTick(750)).toBeCloseTo(3 - 1.5, 9); // đích 39 kẹp xuống tick − 1,5
  });

  it('pingMs = trung vị 5 mẫu thật gần nhất, làm tròn', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    pong(clock, 0, 100);
    pong(clock, 1_000, 40.4);
    expect(clock.pingMs()).toBe(70); // trung vị của 2 mẫu = trung bình hai giá trị giữa
    for (const [i, rtt] of [300, 10, 20, 30, 50].entries()) pong(clock, 10_000 + i * 1_000, rtt);
    expect(clock.pingMs()).toBe(30); // chỉ 5 mẫu cuối: 300, 10, 20, 30, 50
  });

  it('welcome mới khởi tạo lại: bỏ mẫu và pingMs cũ', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    pong(clock, 0, 30);
    clock.resetWithWelcome({ serverTime: 9_000, tick: 5 }, 8_000);
    expect(clock.pingMs()).toBeNull();
    expect(clock.best()).toMatchObject({ provisional: true, tick: 5 });
    expect(clock.serverTickNow(8_000)).toBeCloseTo(5, 9);
  });
});

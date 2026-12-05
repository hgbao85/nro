// PROTOCOL.md mục 7.3–7.4: mẫu tạm từ welcome, rtt nhỏ nhất trong 10 mẫu, bỏ mẫu hỏng, công thức tick, kẹp renderTick
// (+2/−4 → lấy lại mốc theo mẫu mới nhất), pingMs = trung vị 5 mẫu thật gần nhất.
import { CLOCK_SYNC_SAMPLES, INTERP_DELAY_MS, TICK_MS } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { ClockSync } from './clock-sync';

/** Pong của ping gửi lúc `sentAt`, nhận lúc `sentAt + rtt`; server ở đúng giữa đường, giờ server = client + `skew`. */
function pong(clock: ClockSync, sentAt: number, rtt: number, skew = 1_000_000, tickAtZero = 0): boolean {
  const serverTime = sentAt + rtt / 2 + skew;
  const tick = tickAtZero + (sentAt + rtt / 2) / TICK_MS;
  return clock.onPong({ clientTime: sentAt, serverTime, tick }, sentAt + rtt);
}

describe('ClockSync', () => {
  it('trước welcome: mọi ước lượng là NaN, pingMs null', () => {
    const clock = new ClockSync();
    expect(clock.serverTickNow(0)).toBeNaN();
    expect(clock.arrivalTick(0)).toBeNaN();
    expect(clock.renderTick(0, 10)).toBeNaN();
    expect(clock.serverNow(0)).toBeNaN();
    expect(clock.pingMs()).toBeNull();
  });

  it('welcome tạo mẫu tạm rtt 0; pong thật đầu tiên thay mẫu tạm', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 5_000, tick: 100 }, 1_000);
    expect(clock.best()).toMatchObject({ rtt: 0, provisional: true });
    expect(clock.serverTickNow(1_050)).toBeCloseTo(101, 9); // 100 + 50 ms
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

  it('công thức offset, serverTickNow, arrivalTick, renderTick', () => {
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
    const render = clock.arrivalTick(now) - INTERP_DELAY_MS / TICK_MS;
    expect(clock.renderTick(now, Math.round(render) + 2)).toBeCloseTo(render, 9);
  });

  it('renderTick vượt snapshot mới nhất quá 2 tick hoặc tụt quá 4 tick → lấy lại mốc theo mẫu mới nhất', () => {
    const clock = new ClockSync();
    clock.resetWithWelcome({ serverTime: 0, tick: 0 }, 0);
    pong(clock, 1_000, 20); // mẫu tốt nhất: tick 0 tại client 0
    pong(clock, 2_000, 200, 1_000_000, 30); // mẫu mới nhất: server vừa khởi động lại, tick lệch +30
    const now = 4_000;
    const fromBest = clock.arrivalTick(now) - 2;
    const fromLatest = 30 + now / TICK_MS - 100 / TICK_MS - 2;
    expect(clock.renderTick(now, fromBest)).toBeCloseTo(fromBest, 9); // trong cửa sổ
    expect(clock.renderTick(now, fromBest - 1.99)).toBeCloseTo(fromBest, 9); // vượt chưa quá 2 tick: vẫn giữ
    expect(clock.renderTick(now, fromBest - 2.01)).toBeCloseTo(fromLatest, 9); // vượt quá 2 tick
    expect(clock.renderTick(now, fromBest + 3.99)).toBeCloseTo(fromBest, 9); // tụt chưa quá 4 tick: vẫn giữ
    expect(clock.renderTick(now, fromBest + 4.01)).toBeCloseTo(fromLatest, 9); // tụt quá 4 tick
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

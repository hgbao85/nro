// Số đo bổ sung chỉ để báo cáo của SmoothnessMeter (`smoothness.extras`, TEST_PLAN mục 5.6.1): frame cạn dữ liệu và
// quãng dài nhất, lệch lúc nhảy/rơi kèm anim, mẫu độ trễ âm, độ trễ theo đích (công thức cũ, D-54); không sinh vi phạm,
// không đổi cổng D-01.
import { AnimId, EntityFlags } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import type { RemoteRender } from '../systems/interpolation-system';
import { EMPTY_SMOOTH_EXTRAS, SmoothnessExtras } from './smoothness-extras';
import { SMOOTHNESS_WARMUP_MS, SmoothnessMeter, type MeterFrame, type MeterSelf } from './smoothness-meter';

const G = EntityFlags.GROUNDED;
const FRAME_MS = 1_000 / 60;

type Mut<T> = { -readonly [K in keyof T]: T[K] };

class Rig {
  now = 0;
  frame = 0;
  renderTick = 99;
  latest = 100;
  lag = 2;
  /** Độ trễ theo đích (tick) của đồng hồ giả; null = bằng `lag`. */
  targetLag: number | null = null;
  /** Tick snapshot vừa ghi nhận vào đồng hồ giả. */
  noted = 0;
  self: Mut<MeterSelf> = {
    x: 100,
    y: 500,
    predictedX: 100,
    predictedY: 500,
    serverX: 100,
    serverY: 500,
    grounded: true,
    serverGrounded: true,
    anim: AnimId.IDLE,
  };
  others: Mut<RemoteRender>[] = [];
  readonly meter = new SmoothnessMeter({
    renderTick: () => this.noted - this.lag,
    targetTick: () => this.noted - (this.targetLag ?? this.lag),
  });

  /** welcome + map:enter tại `now` (một lần đặt lại), rồi chạy hết 2 s khởi động. */
  start(): this {
    this.meter.reset(this.now);
    this.run(SMOOTHNESS_WARMUP_MS + FRAME_MS);
    return this;
  }

  step(dt = FRAME_MS): void {
    this.now += dt;
    this.frame += 1;
    const f: MeterFrame = {
      frame: this.frame,
      now: this.now,
      welcomes: 0,
      enters: 0,
      renderTick: this.renderTick,
      latestSnapshotTick: this.latest,
      self: this.self,
      others: this.others,
    };
    this.meter.onFrame(f);
    for (const o of this.others) o.discontinuity = false;
  }

  run(ms: number): void {
    const until = this.now + ms;
    while (this.now + FRAME_MS <= until) this.step();
  }

  /** Snapshot `tick` áp dụng lúc `now`: như WorldFeed, ghi nhận vào đồng hồ trước khi đo. */
  apply(tick: number): void {
    this.noted = tick;
    this.meter.onSnapshotApplied(tick, this.now);
  }
}

const other = (eid: number, over: Partial<RemoteRender> = {}): Mut<RemoteRender> => ({
  eid,
  x: 300,
  y: 500,
  anim: AnimId.IDLE,
  flags: G,
  facingLeft: false,
  linkdead: false,
  mode: 'interp',
  discontinuity: false,
  serverX: 300,
  serverY: 500,
  serverFlags: G,
  ...over,
});

describe('SmoothnessMeter.extras (chỉ báo cáo)', () => {
  it('ban đầu rỗng', () => {
    const meter = new SmoothnessMeter({ renderTick: () => Number.NaN, targetTick: () => Number.NaN });
    expect(meter.snapshot().extras).toEqual(EMPTY_SMOOTH_EXTRAS);
  });

  it('frame cạn dữ liệu: chỉ đếm lúc đang đo; quãng dài nhất tính tới frame có dữ liệu lại', () => {
    const r = new Rig();
    r.meter.reset(r.now);
    r.renderTick = 100.4; // cạn trong 2 s khởi động: không đếm
    r.run(500);
    r.renderTick = 99;
    r.run(SMOOTHNESS_WARMUP_MS);
    expect(r.meter.snapshot().extras.starved).toEqual(EMPTY_SMOOTH_EXTRAS.starved);
    r.renderTick = 100; // đúng tick mới nhất: chưa cạn
    r.run(100);
    r.renderTick = 100.2;
    for (let i = 0; i < 3; i++) r.step();
    const firstAt = r.now - 2 * FRAME_MS;
    r.renderTick = 99.5;
    r.step();
    r.renderTick = 101; // quãng thứ hai dài hơn, còn mở
    for (let i = 0; i < 7; i++) r.step();
    const s = r.meter.snapshot();
    expect(s.extras.starved).toMatchObject({ frames: 10, stretches: 2 });
    expect(s.extras.starved.longestMs).toBeCloseTo(6 * FRAME_MS, 6);
    expect(s.extras.starved.longestAt).toBeCloseTo(firstAt + 4 * FRAME_MS, 6);
    expect(s.violations).toEqual([]);
    r.meter.reset(r.now + FRAME_MS); // đặt lại đóng quãng đang mở
    expect(r.meter.snapshot().extras.starved.longestMs).toBeCloseTo(7 * FRAME_MS, 6);
  });

  it('lệch lúc nhảy/rơi của mình: ghi lệch lớn nhất, |Δy| và anim; không vào driftPx, không vi phạm', () => {
    const r = new Rig().start();
    Object.assign(r.self, { grounded: false, anim: AnimId.JUMP, serverY: 460 }); // lệch 40 px theo y
    r.step();
    Object.assign(r.self, { anim: AnimId.FALL, serverX: 70, serverY: 480 }); // hypot(30, 20) ≈ 36 px
    r.step();
    Object.assign(r.self, { grounded: true, anim: AnimId.IDLE, serverX: 100, serverY: 500 });
    r.step();
    const s = r.meter.snapshot();
    expect(s.extras.driftAirPx.self).toMatchObject({
      count: 2,
      maxPx: 40,
      dyPx: 40,
      anim: AnimId.JUMP,
      subject: 'self',
    });
    expect(s.extras.driftAirPx.self.at).toBeCloseTo(r.now - 2 * FRAME_MS, 6);
    expect(s.driftPx.self.over).toBe(0);
    expect(s.violations).toEqual([]);
  });

  it('lệch lúc nhảy/rơi của người khác: bỏ frame spawn và 500 ms sau đó, ghi eid và anim', () => {
    const r = new Rig().start();
    const o = other(4, { discontinuity: true, flags: 0, anim: AnimId.FALL, serverY: 400 });
    r.others.push(o);
    r.step(); // frame spawn
    r.run(300); // < 500 ms sau gián đoạn
    expect(r.meter.snapshot().extras.driftAirPx.others.count).toBe(0);
    r.run(300);
    o.serverY = 380; // một phía trên không: lệch 120 px theo y
    r.step();
    const s = r.meter.snapshot();
    expect(s.extras.driftAirPx.others).toMatchObject({ maxPx: 120, dyPx: 120, anim: AnimId.FALL, subject: 4 });
    expect(s.extras.driftAirPx.others.count).toBeGreaterThan(1);
    expect(s.driftPx.others.count).toBe(0);
    expect(s.violations).toEqual([]);
  });

  it('mẫu độ trễ âm: đếm cả lúc khởi động, nhỏ nhất kèm ms từ lần đặt lại', () => {
    const r = new Rig();
    r.meter.reset(r.now);
    r.run(200);
    r.lag = -3; // renderTick vượt tick snapshot 3 tick: −150 ms
    r.apply(50);
    const firstAt = r.now;
    r.lag = 2;
    r.apply(51);
    r.run(SMOOTHNESS_WARMUP_MS);
    r.lag = -1; // −50 ms lúc đang đo: vào phân phối (a) như cũ
    r.apply(52);
    const s = r.meter.snapshot();
    expect(s.extras.negativeDelay).toMatchObject({ count: 2, measuring: 1, minMs: -150, minAt: firstAt });
    expect(s.extras.negativeDelay.minSinceResetMs).toBeCloseTo(firstAt, 6);
    expect(s.interpDelayMs).toMatchObject({ count: 1, over: 1, min: -50 });
  });

  it('độ trễ theo đích (công thức cũ, D-54): chỉ lúc đang đo, nhỏ nhất và số mẫu ngoài [70, 130]', () => {
    const r = new Rig();
    r.meter.reset(r.now);
    r.targetLag = 0.9; // 45 ms trong 2 s khởi động: không ghi
    r.apply(40);
    expect(r.meter.snapshot().extras.targetDelay).toEqual(EMPTY_SMOOTH_EXTRAS.targetDelay);
    r.run(SMOOTHNESS_WARMUP_MS + FRAME_MS);
    r.apply(41); // 45 ms
    r.targetLag = 1.8; // 90 ms
    r.apply(42);
    r.targetLag = 2.7; // 135 ms
    r.apply(43);
    const s = r.meter.snapshot();
    expect(s.extras.targetDelay.outside70_130).toBe(2);
    expect(s.extras.targetDelay.min).toBeCloseTo(45, 6);
    expect(s.interpDelayMs).toMatchObject({ count: 3, over: 0 }); // tick vẽ = tick − 2: 100 ms
    expect(s.violations).toEqual([]);
  });

  it('bản tóm tắt giữ nguyên đối tượng khi không có gì đổi', () => {
    const e = new SmoothnessExtras();
    const a = e.snapshot();
    e.frame(99, 100, true, 10);
    expect(e.snapshot()).toBe(a);
    e.frame(101, 100, true, 20);
    expect(e.snapshot()).not.toBe(a);
    expect(e.snapshot().starved).toMatchObject({ frames: 1, stretches: 1, longestMs: 0, longestAt: 20 });
  });

  it('độ trễ theo đích: mẫu trong ngưỡng, không nhỏ hơn min, giữ nguyên đối tượng', () => {
    const e = new SmoothnessExtras();
    e.targetDelaySample(90, false, true);
    const a = e.snapshot();
    e.targetDelaySample(95, false, true);
    e.targetDelaySample(90, false, true);
    e.targetDelaySample(80, false, false); // không đo: bỏ
    expect(e.snapshot()).toBe(a);
    e.targetDelaySample(85, false, true);
    expect(e.snapshot()).not.toBe(a);
    expect(e.snapshot().targetDelay).toEqual({ min: 85, outside70_130: 0 });
    const b = e.snapshot();
    e.targetDelaySample(140, true, true);
    expect(e.snapshot()).not.toBe(b);
    expect(e.snapshot().targetDelay).toEqual({ min: 85, outside70_130: 1 });
  });
});

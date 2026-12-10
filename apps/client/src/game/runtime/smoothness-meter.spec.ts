// SmoothnessMeter (C4.2, A-303, A-304): đúng định nghĩa nghiêm của hợp đồng — khoảng trống 150 ms sinh bước 33 px LÀ
// vi phạm; chỉ frame spawn/snap/welcome/map:enter được bỏ; snap reconcile của mình vẫn tính; lọc trạng thái ổn định cho
// độ lệch; 2 s khởi động; đặt lại khi welcome/map:enter; giữ 50 vi phạm đầu; độ trễ đo lúc áp dụng snapshot.
import { AnimId, EntityFlags, RUN_SPEED } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import type { RemoteRender } from '../systems/interpolation-system';
import { SMOOTHNESS_WARMUP_MS, SmoothnessMeter, type MeterSelf } from './smoothness-meter';

const G = EntityFlags.GROUNDED;
const PX_PER_MS = RUN_SPEED / 1_000; // 0,22
const FRAME_MS = 1_000 / 60;

type Mut<T> = { -readonly [K in keyof T]: T[K] };

const render = (eid: number, over: Partial<RemoteRender> = {}): Mut<RemoteRender> => ({
  eid,
  x: 0,
  y: 500,
  anim: AnimId.RUN,
  flags: G,
  facingLeft: false,
  linkdead: false,
  mode: 'interp',
  discontinuity: false,
  serverX: 0,
  serverY: 500,
  serverFlags: G,
  ...over,
});

class Driver {
  frame = 0;
  now = 0;
  welcomes = 0;
  enters = 0;
  renderTick = Number.NaN;
  latest = 0;
  self: Mut<MeterSelf> | null = {
    x: 0,
    y: 500,
    predictedX: 0,
    predictedY: 500,
    serverX: 0,
    serverY: 500,
    grounded: true,
    serverGrounded: true,
    anim: 2,
  };
  others: Mut<RemoteRender>[] = [];
  readonly meter: SmoothnessMeter;

  constructor(renderTick: (now: number, latest: number) => number = () => Number.NaN) {
    this.meter = new SmoothnessMeter({ renderTick });
  }

  /** Bắt đầu như màn Game: welcome rồi map:enter tại now, rồi chạy hết 2 s khởi động. */
  start(): this {
    this.welcomes += 1;
    this.meter.reset(this.now);
    this.enters += 1;
    this.meter.reset(this.now);
    this.run(SMOOTHNESS_WARMUP_MS + FRAME_MS);
    return this;
  }

  /** Một frame sau `dt` ms; self và người khác chạy đều 220 px/s. */
  step(dt = FRAME_MS, move = true): void {
    this.now += dt;
    this.frame += 1;
    if (move && this.self !== null) {
      this.self.x += PX_PER_MS * dt;
      this.self.serverX = this.self.x - 15;
    }
    if (this.self !== null) {
      this.self.predictedX = this.self.x;
      this.self.predictedY = this.self.y;
    }
    for (const o of this.others) {
      if (move) o.x += PX_PER_MS * dt;
      o.serverX = o.x + 15;
    }
    this.meter.onFrame({
      frame: this.frame,
      now: this.now,
      welcomes: this.welcomes,
      enters: this.enters,
      renderTick: this.renderTick,
      latestSnapshotTick: this.latest,
      self: this.self,
      others: this.others,
    });
    for (const o of this.others) o.discontinuity = false;
  }

  run(ms: number): void {
    const until = this.now + ms;
    while (this.now + FRAME_MS <= until) this.step();
  }
}

describe('SmoothnessMeter', () => {
  it('chạy đều 60 FPS: không vi phạm; đo bước, lệch ổn định, FPS', () => {
    const d = new Driver().start();
    d.others.push(render(5, { x: 300, discontinuity: true }));
    d.run(3_000);
    const s = d.meter.snapshot();
    expect(s.measuring).toBe(true);
    expect(s.stepPx.self.count).toBeGreaterThan(170);
    expect(s.stepPx.self.max).toBeCloseTo(PX_PER_MS * FRAME_MS, 6);
    expect(s.stepPx.others.count).toBeGreaterThan(170);
    expect(s.driftPx.self.over + s.driftPx.others.over).toBe(0);
    expect(s.driftPx.others.count).toBeGreaterThan(100);
    expect(s.fps.count).toBeGreaterThanOrEqual(2);
    expect(s.fps.min).toBeGreaterThanOrEqual(59);
    expect(s.violations).toEqual([]);
    expect(s.excluded).toMatchObject({ spawn: 1, teleport: 0, welcome: 1, mapEnter: 1 }); // cùng một frame
  });

  it('khoảng trống 150 ms sinh bước 33 px LÀ vi phạm (không bỏ qua frame giật)', () => {
    const d = new Driver().start();
    d.others.push(render(7, { x: 1_000 }));
    d.run(500);
    d.step(150);
    const s = d.meter.snapshot();
    expect(s.stepPx.self.over).toBe(1);
    expect(s.stepPx.others.over).toBe(1);
    expect(s.stepPx.self.max).toBeCloseTo(33, 6);
    expect(s.violations.map((v) => [v.metric, v.subject])).toEqual([
      ['step', 'self'],
      ['step', 7],
    ]);
    expect(s.violations[0]?.value).toBeCloseTo(33, 6);
    expect(s.violations[0]).toMatchObject({ frame: d.frame, now: d.now });
  });

  it('snap reconcile của mình (nhảy 64 px không do server) vẫn bị tính', () => {
    const d = new Driver().start();
    d.run(100);
    if (d.self !== null) d.self.x += 64;
    d.step();
    expect(d.meter.snapshot().violations).toMatchObject([{ metric: 'step', subject: 'self' }]);
  });

  it('`snap` do client của người khác (frame giật, không qua mẫu server lệch > 96 px) vẫn bị tính (A-304)', () => {
    const d = new Driver().start();
    const o = render(3, { x: 100 });
    d.others.push(o);
    d.run(100);
    Object.assign(o, { x: o.x + 99, mode: 'snap' }); // InterpolationSystem chỉ đặt `discontinuity` khi snap do server
    d.step();
    const s = d.meter.snapshot();
    expect([s.violations, s.excluded.teleport]).toMatchObject([[{ metric: 'step', subject: 3 }], 0]);
  });

  it('chỉ bỏ gián đoạn do server: frame đầu sau spawn, snap > 96 px, frame mang welcome/map:enter', () => {
    const d = new Driver().start();
    const o = render(3, { x: 100 });
    d.others.push(o);
    d.run(100);
    o.x += 200; // đặt thẳng do server
    o.mode = 'snap';
    o.discontinuity = true;
    d.step();
    o.mode = 'interp';
    d.others.push(render(4, { x: 2_000, discontinuity: true })); // spawn
    d.step();
    d.run(600);
    d.enters += 1; // map:enter mới: frame mang nó không đo bước, rồi khởi động lại 2 s
    d.meter.reset(d.now);
    if (d.self !== null) d.self.x += 500;
    o.x += 500;
    d.step();
    const s = d.meter.snapshot();
    expect(s.violations).toEqual([]);
    expect(s.excluded).toMatchObject({ spawn: 1, teleport: 1, mapEnter: 2, welcome: 1 });
    expect(s.measuring).toBe(false);
    expect(s.sinceMs).toBe(d.now - FRAME_MS);
  });

  it('lệch của mình đo từ vị trí dự đoán (self.predicted ↔ self.server), không từ vị trí vẽ có offset reconcile', () => {
    const d = new Driver().start();
    d.run(600);
    const self = d.self; // predictedX/Y = x/y sau mỗi bước của Driver
    if (self === null) throw new Error('self');
    d.meter.onFrame({ ...frameOf(d), self: { ...self, x: self.x + 40, serverX: self.x - 10 } });
    expect(d.meter.snapshot().driftPx.self.over).toBe(0);
    d.meter.onFrame({ ...frameOf(d), self: { ...self, x: self.x - 34, serverX: self.x - 34 } });
    expect(d.meter.snapshot().driftPx.self.over).toBe(1);
  });

  it('lệch chỉ tính ở trạng thái ổn định: đứng đất cả hai phía, anim IDLE/WALK/RUN, 500 ms sau gián đoạn', () => {
    const d = new Driver().start();
    const self = d.self;
    if (self === null) throw new Error('self');
    self.grounded = false; // đang nhảy: lệch lớn chỉ báo, không tính
    self.anim = AnimId.JUMP;
    d.meter.onFrame({ ...frameOf(d), self: { ...self, serverX: self.x - 80 } });
    expect(d.meter.snapshot().driftPx.self.over).toBe(0);
    const o = render(9, { x: 500, discontinuity: true });
    d.others.push(o);
    d.step();
    o.flags = 0; // trên không ở phía vẽ
    d.meter.onFrame({ ...frameOf(d), others: [{ ...o, serverX: o.x + 80 }] });
    o.flags = G;
    d.meter.onFrame({ ...frameOf(d), others: [{ ...o, serverX: o.x + 80 }] }); // < 500 ms sau spawn
    expect(d.meter.snapshot().driftPx.others.count).toBe(0);
    d.run(600);
    d.meter.onFrame({ ...frameOf(d), others: [{ ...o, serverX: o.x + 34 }] });
    self.grounded = true;
    self.anim = AnimId.WALK;
    d.meter.onFrame({ ...frameOf(d), self: { ...self, serverX: self.x - 34 }, others: [] });
    const s = d.meter.snapshot();
    expect(s.driftPx.others.over).toBe(1);
    expect(s.driftPx.self.over).toBe(1);
    expect(s.violations.map((v) => [v.metric, v.subject])).toEqual([
      ['drift', 9],
      ['drift', 'self'],
    ]);
  });

  it('2 s khởi động: chưa đo gì (kể cả bước lớn); trước lần đặt lại đầu tiên không đo', () => {
    const d = new Driver();
    d.run(3_000);
    expect(d.meter.snapshot()).toMatchObject({ measuring: false, frames: 0 });
    d.welcomes += 1;
    d.meter.reset(d.now);
    d.run(500);
    d.step(300);
    let s = d.meter.snapshot();
    expect(s).toMatchObject({ measuring: false, frames: 0 });
    expect(s.stepPx.self.count).toBe(0);
    d.run(SMOOTHNESS_WARMUP_MS);
    s = d.meter.snapshot();
    expect(s.measuring).toBe(true);
    expect(s.frames).toBeGreaterThan(0);
  });

  it('FPS: cửa sổ 1 s dưới 55 là vi phạm', () => {
    const d = new Driver().start();
    d.run(1_100);
    for (let i = 0; i < 50; i++) d.step(1_000 / 45, false);
    const s = d.meter.snapshot();
    expect(s.fps.over).toBeGreaterThanOrEqual(1);
    expect(s.violations.some((v) => v.metric === 'fps' && v.subject === 'self' && v.value < 55)).toBe(true);
  });

  it('độ trễ: đo lúc áp dụng snapshot, [70, 130] ms; trước khởi động chỉ cập nhật lastDelayMs', () => {
    let lag = 2;
    const d = new Driver((_now, latest) => latest - lag);
    d.meter.onSnapshotApplied(10, 0);
    expect(d.meter.lastDelayMs).toBe(100);
    d.start();
    d.meter.onSnapshotApplied(11, d.now);
    lag = 2.7; // 135 ms
    d.meter.onSnapshotApplied(12, d.now);
    lag = 1.3; // 65 ms
    d.meter.onSnapshotApplied(13, d.now);
    const s = d.meter.snapshot();
    expect(s.interpDelayMs).toMatchObject({ count: 3, over: 2 });
    expect(d.meter.lastDelayMs).toBeCloseTo(65, 6);
    expect(s.violations.map((v) => v.metric)).toEqual(['delay', 'delay']);
  });

  it('chuỗi độ trễ theo frame chỉ tham khảo: ghi phân phối, không sinh vi phạm', () => {
    const d = new Driver().start();
    d.latest = 100;
    d.renderTick = 99; // 50 ms, ngoài [70, 130]
    d.run(200);
    const s = d.meter.snapshot();
    expect(s.interpDelayFrameMs.count).toBeGreaterThan(5);
    expect(s.interpDelayFrameMs.over).toBe(s.interpDelayFrameMs.count);
    expect(s.violations).toEqual([]);
  });

  it('giữ 50 vi phạm đầu tiên; đếm over vẫn đủ', () => {
    const d = new Driver().start();
    for (let i = 0; i < 70; i++) {
      if (d.self !== null) d.self.x += 40;
      d.step();
    }
    const s = d.meter.snapshot();
    expect(s.violations).toHaveLength(50);
    expect(s.stepPx.self.over).toBe(70);
  });
});

function frameOf(d: Driver) {
  d.frame += 1;
  d.now += FRAME_MS;
  return {
    frame: d.frame,
    now: d.now,
    welcomes: d.welcomes,
    enters: d.enters,
    renderTick: d.renderTick,
    latestSnapshotTick: d.latest,
    self: d.self,
    others: d.others,
  };
}

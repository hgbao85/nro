// SmoothnessMeter → `violationLog` (chỉ báo cáo, QA-P1-18): mỗi loại vi phạm D-01 được ghi kèm giá trị và mốc giờ mà
// không đổi cổng (`over` và 50 vi phạm đầu như cũ): (a) tick, tick vẽ, tick đích, khoảng tới snapshot trước và tới frame
// vẽ gần nhất; (b) (d) đối tượng, px, khoảng tới frame trước; (c) cửa sổ, số frame, khoảng trống dài nhất, trung vị
// khoảng cách frame 2 s trước/sau (đổi tần số quét). Frame không có vi phạm không tạo bản tóm tắt mới.
import { AnimId, EntityFlags } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import type { RemoteRender } from '../systems/interpolation-system';
import { SMOOTHNESS_WARMUP_MS, SmoothnessMeter, type MeterSelf } from './smoothness-meter';

const ORIGIN = 1_798_000_000_000;
const HZ60 = 1_000 / 60;
const HZ120 = 1_000 / 120;
type Mut<T> = { -readonly [K in keyof T]: T[K] };

class Rig {
  frame = 0;
  now = 0;
  noted = 0;
  lag = 2;
  others: Mut<RemoteRender>[] = [];
  readonly self: Mut<MeterSelf> = {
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
  readonly meter = new SmoothnessMeter(
    { renderTick: () => this.noted - this.lag, targetTick: () => this.noted - 2.5 },
    ORIGIN,
  );

  start(): this {
    this.meter.reset(0);
    this.run(SMOOTHNESS_WARMUP_MS + 500, HZ60);
    return this;
  }

  step(dt: number): void {
    this.now += dt;
    this.frame += 1;
    this.meter.onFrame({
      frame: this.frame,
      now: this.now,
      welcomes: 0,
      enters: 0,
      renderTick: Number.NaN,
      latestSnapshotTick: 0,
      self: this.self,
      others: this.others,
    });
  }

  run(ms: number, dt: number): void {
    const until = this.now + ms;
    while (this.now + dt <= until + 1e-9) this.step(dt);
  }

  snapshot(tick: number, at: number): void {
    this.noted = tick;
    this.meter.onSnapshotApplied(tick, at);
  }
}

const other = (eid: number, x: number): Mut<RemoteRender> => ({
  eid,
  x,
  y: 500,
  anim: AnimId.RUN,
  flags: EntityFlags.GROUNDED,
  facingLeft: false,
  linkdead: false,
  mode: 'interp',
  discontinuity: false,
  serverX: x,
  serverY: 500,
  serverFlags: EntityFlags.GROUNDED,
});

describe('SmoothnessMeter — violationLog', () => {
  it('không vi phạm: log rỗng và giữ nguyên object qua các frame', () => {
    const r = new Rig().start();
    const a = r.meter.snapshot().violationLog;
    r.run(1_500, HZ60);
    expect(r.meter.snapshot().violationLog).toBe(a);
    expect(a).toMatchObject({ cap: 20, delay: [], step: [], fps: [], drift: [] });
  });

  it('(a) mẫu ngoài 70–130 ms: tick, tick vẽ, tick đích, khoảng tới snapshot trước và frame gần nhất, epochMs', () => {
    const r = new Rig().start();
    const t0 = r.now + 5;
    r.snapshot(200, t0);
    r.lag = 1.2; // 60 ms
    r.snapshot(201, t0 + 140);
    const s = r.meter.snapshot();
    expect(s.interpDelayMs.over).toBe(1);
    expect(s.violations).toHaveLength(1);
    const v = s.violationLog.delay[0];
    expect(v).toMatchObject({ tick: 201, targetTick: 198.5, frame: r.frame, at: t0 + 140, epochMs: ORIGIN + t0 + 140 });
    expect(v?.delayMs).toBeCloseTo(60, 6);
    expect(v?.renderTick).toBeCloseTo(199.8, 9);
    expect(v?.gapMs).toBe(140);
    expect(v?.sinceFrameMs).toBe(145);
  });

  it('(c) đứng hình 900 ms giữa 60 Hz và 120 Hz: cửa sổ, khoảng trống dài nhất, trung vị trước/sau', () => {
    const r = new Rig().start();
    r.run(2_000, HZ60);
    r.run(400, HZ60);
    r.step(900);
    const stallEnd = r.now;
    r.run(1_000, HZ120);
    let s = r.meter.snapshot();
    expect(s.fps.over).toBe(1);
    const w = s.violationLog.fps[0];
    expect(w).toBeDefined();
    if (w === undefined) return;
    expect(w.fps).toBeLessThan(55);
    expect(w.fps).toBeCloseTo((w.frames * 1_000) / (w.endAt - w.startAt), 9);
    expect(w.longestGapMs).toBeCloseTo(900, 9);
    expect(w.longestGapEndAt).toBe(stallEnd);
    expect(w.startAt).toBeLessThan(stallEnd - 900);
    expect(w.endAt).toBeGreaterThanOrEqual(stallEnd);
    expect([w.startEpochMs, w.endEpochMs]).toEqual([ORIGIN + w.startAt, ORIGIN + w.endAt]);
    expect(w.before.medianMs).toBeCloseTo(HZ60, 6);
    expect(w.after).toBeNull(); // chưa đủ 2 s sau cửa sổ
    r.run(1_200, HZ120);
    s = r.meter.snapshot();
    expect(s.violationLog.fps[0]?.after?.medianMs).toBeCloseTo(HZ120, 6);
    expect(s.violations.filter((x) => x.metric === 'fps')).toHaveLength(1);
  });

  it('(b) bước và (d) lệch: đối tượng, px, khoảng tới frame trước', () => {
    const r = new Rig().start();
    const o = other(9, 400);
    r.others.push(o);
    r.run(600, HZ60);
    r.self.x += 40;
    r.self.predictedX = r.self.x;
    r.self.serverX = r.self.x;
    o.serverX = o.x + 34;
    r.step(20);
    const log = r.meter.snapshot().violationLog;
    expect(log.step).toHaveLength(1);
    expect(log.step[0]).toMatchObject({ subject: 'self', px: 40, frame: r.frame, at: r.now, epochMs: ORIGIN + r.now });
    expect(log.step[0]?.frameGapMs).toBeCloseTo(20, 9);
    expect(log.drift).toHaveLength(1);
    expect(log.drift[0]).toMatchObject({ subject: 9, px: 34, at: r.now });
  });

  it('giữ 20 vi phạm đầu mỗi loại; `over` và danh sách 50 cái đầu không đổi', () => {
    const r = new Rig().start();
    for (let i = 0; i < 30; i++) {
      r.self.x += 40;
      r.self.predictedX = r.self.x;
      r.self.serverX = r.self.x;
      r.step(HZ60);
    }
    const s = r.meter.snapshot();
    expect(s.stepPx.self.over).toBe(30);
    expect(s.violations).toHaveLength(30);
    expect(s.violationLog.step).toHaveLength(20);
    expect(s.violationLog.step[19]?.frame).toBe(s.violations[19]?.frame);
  });
});

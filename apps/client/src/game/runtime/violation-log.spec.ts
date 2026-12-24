// FrameTimeline và ViolationLog (chỉ báo cáo, QA-P1-18): trung vị khoảng cách frame theo quãng (kể cả khi vòng đã
// quay), mốc giờ hệ thống = timeOrigin + at, trần 20 vi phạm mỗi loại (kể cả reconcile đặt thẳng), phần "sau" của cửa
// sổ FPS điền khi đủ 2 s, bản tóm tắt giữ nguyên object khi không có gì đổi.
import { describe, expect, it } from 'vitest';
import { FrameTimeline } from './frame-timeline';
import { EMPTY_VIOLATION_LOG, FRAME_PACE_SPAN_MS, VIOLATION_LOG_CAP, ViolationLog } from './violation-log';

const ORIGIN = 1_798_000_000_000;

function fill(t: FrameTimeline, from: number, to: number, step: number): number {
  let now = from;
  for (; now <= to + 1e-9; now += step) t.push(now);
  return now - step;
}

describe('FrameTimeline', () => {
  it('trung vị khoảng cách của các frame nằm trong [from, to]; rỗng → null', () => {
    const t = new FrameTimeline();
    expect(t.pace(0, 1_000)).toEqual({ medianMs: null, intervals: 0 });
    const end = fill(t, 0, 1_000, 10);
    fill(t, end + 25, end + 25 + 500, 25);
    expect(t.pace(0, 1_000)).toEqual({ medianMs: 10, intervals: 100 });
    const late = t.pace(1_025, 1_525);
    expect(late.medianMs).toBeCloseTo(25, 9);
    expect(late.intervals).toBe(20);
    expect(t.pace(900, 1_100).medianMs).toBe(10); // 10 khoảng 10 ms và 4 khoảng 25 ms → trung vị 10
  });

  it('chỉ còn frame trong vòng: frame đã bị ghi đè không được tính', () => {
    const t = new FrameTimeline(8);
    fill(t, 0, 70, 10); // 8 frame: 0..70
    fill(t, 90, 170, 20); // ghi đè 0..40: còn 50, 60, 70, 90, 110, 130, 150, 170
    const p = t.pace(0, 200);
    expect(p.intervals).toBe(7);
    expect(p.medianMs).toBe(20);
  });
});

describe('ViolationLog', () => {
  it('epochMs = timeOrigin + at; mỗi loại giữ 20 cái đầu', () => {
    const log = new ViolationLog(new FrameTimeline(), ORIGIN);
    expect(log.snapshot()).toBe(EMPTY_VIOLATION_LOG);
    for (let i = 0; i < VIOLATION_LOG_CAP + 5; i++) {
      log.addMotion('step', 'self', 40 + i, i, 1_000 + i, 16);
      log.addMotion('drift', 7, 34, i, 2_000 + i, null);
      log.addDelay({
        delayMs: 60,
        tick: 100 + i,
        renderTick: 98.8 + i,
        targetTick: 98 + i,
        gapMs: 50,
        sinceFrameMs: 3,
        frame: i,
        at: 3_000 + i,
      });
      log.addSnap({ count: i + 1, errPx: 64 + i, measuring: i > 0, frame: i, at: 4_000 + i });
    }
    const s = log.snapshot();
    expect(s.cap).toBe(VIOLATION_LOG_CAP);
    expect([s.step.length, s.drift.length, s.delay.length, s.fps.length, s.snap.length]).toEqual([20, 20, 20, 0, 20]);
    expect(s.snap[0]).toEqual({ count: 1, errPx: 64, measuring: false, frame: 0, at: 4_000, epochMs: ORIGIN + 4_000 });
    expect(s.snap[19]).toMatchObject({ count: 20, measuring: true });
    expect(s.step[0]).toEqual({
      subject: 'self',
      px: 40,
      frameGapMs: 16,
      frame: 0,
      at: 1_000,
      epochMs: ORIGIN + 1_000,
    });
    expect(s.drift[19]).toMatchObject({ subject: 7, frameGapMs: null, at: 2_019, epochMs: ORIGIN + 2_019 });
    expect(s.delay[0]).toMatchObject({ delayMs: 60, tick: 100, gapMs: 50, sinceFrameMs: 3, epochMs: ORIGIN + 3_000 });
  });

  it('cửa sổ FPS: trung vị 2 s trước ngay khi ghi, 2 s sau điền khi đủ; bản tóm tắt chỉ đổi khi có thay đổi', () => {
    const timeline = new FrameTimeline();
    const log = new ViolationLog(timeline, ORIGIN);
    const startAt = fill(timeline, 0, 3_000, 1_000 / 60); // 60 Hz trước cửa sổ
    const endAt = startAt + 1_100;
    timeline.push(endAt); // một khoảng trống 1,1 s
    log.addFps({ fps: 0.9, frames: 1, startAt, endAt, longestGapMs: 1_100, longestGapEndAt: endAt, frame: 9 });
    const a = log.snapshot();
    expect(a.fps[0]).toMatchObject({ startEpochMs: ORIGIN + startAt, endEpochMs: ORIGIN + endAt, after: null });
    expect(a.fps[0]?.before.medianMs).toBeCloseTo(1_000 / 60, 6);
    let now = endAt;
    while (now + 1_000 / 120 < endAt + FRAME_PACE_SPAN_MS) {
      now += 1_000 / 120; // 120 Hz sau cửa sổ (đổi tần số quét màn hình)
      timeline.push(now);
      log.onFrame(now);
      expect(log.snapshot()).toBe(a);
    }
    now = endAt + FRAME_PACE_SPAN_MS;
    timeline.push(now);
    log.onFrame(now);
    const b = log.snapshot();
    expect(b).not.toBe(a);
    expect(b.fps[0]?.after?.medianMs).toBeCloseTo(1_000 / 120, 6);
    expect(b.fps[0]?.after?.intervals).toBeGreaterThan(200);
    timeline.push(now + 8);
    log.onFrame(now + 8);
    expect(log.snapshot()).toBe(b);
  });
});

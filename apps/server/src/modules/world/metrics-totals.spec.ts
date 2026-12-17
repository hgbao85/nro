import { INPUT_QUEUE_MAX } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MetricsTotals, TotalsRing } from './metrics-totals';
import type { TrafficTotals } from './traffic-meter';

const NO_TRAFFIC: TrafficTotals = { bytesSent: 0, bytesRecv: 0, packetsSent: 0, packetsRecv: 0, clientMs: 0 };

describe('MetricsTotals (P1-35)', () => {
  it('đếm tick chạy/bỏ/chậm (> 25 ms)/quá hạn (> 50 ms) cộng dồn', () => {
    const t = new MetricsTotals();
    for (const d of [1, 25, 25.5, 50, 51]) t.recordTick(d);
    t.recordSkipped(3);
    expect(t.capture(100, NO_TRAFFIC, 0)).toMatchObject({
      monoMs: 100,
      ticksRan: 5,
      ticksSkipped: 3,
      ticksSlow: 3,
      ticksOverrun: 1,
    });
  });

  it('độ sâu hàng đợi: phân bố 0..INPUT_QUEUE_MAX, kẹp giá trị ngoài khoảng', () => {
    const t = new MetricsTotals();
    t.recordQueueDepth(0);
    t.recordQueueDepth(1);
    t.recordQueueDepth(1);
    t.recordQueueDepth(INPUT_QUEUE_MAX + 5);
    t.recordQueueDepth(-1);
    const counts = t.capture(0, NO_TRAFFIC, 0).inputQueueDepthCounts;
    expect(counts).toHaveLength(INPUT_QUEUE_MAX + 1);
    expect(counts[0]).toBe(2);
    expect(counts[1]).toBe(2);
    expect(counts[INPUT_QUEUE_MAX]).toBe(1);
  });

  it('bản chụp độc lập: đếm tiếp không đổi bản đã chụp; lấy byte từ TrafficMeter và snapshot bị bỏ từ outbound', () => {
    const t = new MetricsTotals();
    t.recordQueueDepth(2);
    const traffic: TrafficTotals = { bytesSent: 10, bytesRecv: 7, packetsSent: 2, packetsRecv: 1, clientMs: 500 };
    const first = t.capture(1, traffic, 4);
    t.recordQueueDepth(2);
    t.inputQueueDropped += 1;
    expect(first.inputQueueDepthCounts[2]).toBe(1);
    expect(first).toMatchObject({
      bytesSent: 10,
      bytesRecv: 7,
      clientMs: 500,
      snapshotsSkipped: 4,
      inputQueueDropped: 0,
    });
    expect(t.capture(2, traffic, 4).inputQueueDepthCounts[2]).toBe(2);
  });
});

describe('TotalsRing', () => {
  it('chỉ lấy bản chụp khi cách bản trước ≥ everyMs; đầy thì bỏ bản cũ nhất', () => {
    const t = new MetricsTotals();
    const ring = new TotalsRing(3, 1_000);
    expect(ring.oldest()).toBeUndefined();
    const taken: number[] = [];
    for (const now of [0, 500, 999, 1_000, 1_999, 2_000, 3_500]) {
      if (!ring.due(now)) continue;
      taken.push(now);
      ring.push(t.capture(now, NO_TRAFFIC, 0));
    }
    expect(taken).toEqual([0, 1_000, 2_000, 3_500]);
    expect(ring.length).toBe(3);
    expect(ring.oldest()?.monoMs).toBe(1_000);
  });
});

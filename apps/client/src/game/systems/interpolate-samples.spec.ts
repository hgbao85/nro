// sampleAt (C3.3, PROTOCOL.md mục 7.5, A-305): năm quy tắc theo thứ tự, dữ liệu vào không theo thứ tự tick.
import { describe, expect, it } from 'vitest';
import type { RemoteSample } from '../entities/remote-entity-store';
import { INTERP_EXTRAPOLATE_MAX_TICKS, INTERP_TELEPORT_PX } from '../game-constants';
import { crossesServerJump, drawnSampleTick, sampleAt, type SamplePoint } from './interpolate-samples';

const s = (tick: number, x: number, y = 500, anim = 2, flags = 2): RemoteSample => ({ tick, x, y, anim, flags });
const out = (): SamplePoint => ({ x: -1, y: -1, anim: -1, flags: -1, mode: 'interp' });

describe('sampleAt', () => {
  const run = [s(10, 100, 500, 2, 2), s(11, 111, 500, 2, 3), s(12, 122, 490, 3, 1)];

  it('(1) renderTick không hữu hạn → mẫu cuối, hold', () => {
    for (const r of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(sampleAt(run, r, 12, out())).toEqual({ x: 122, y: 490, anim: 3, flags: 1, mode: 'hold' });
    }
  });

  it('(2) renderTick trước mẫu đầu → mẫu đầu, hold', () => {
    expect(sampleAt(run, 9.5, 12, out())).toEqual({ x: 100, y: 500, anim: 2, flags: 2, mode: 'hold' });
  });

  it('(3) nội suy tuyến tính x, y giữa s0 ≤ R < s1; anim, flags theo s0', () => {
    expect(sampleAt(run, 10.25, 12, out())).toEqual({ x: 102.75, y: 500, anim: 2, flags: 2, mode: 'interp' });
    expect(sampleAt(run, 11.5, 12, out())).toEqual({ x: 116.5, y: 495, anim: 2, flags: 3, mode: 'interp' });
    expect(sampleAt(run, 11, 12, out())).toMatchObject({ x: 111, mode: 'interp' }); // đúng tick s0
  });

  it('(3) hai mẫu lệch > 96 px → đứng ở s0 (hold), không nội suy qua; lệch đúng 96 px vẫn nội suy', () => {
    const tp = [s(10, 100), s(11, 100 + INTERP_TELEPORT_PX + 1), s(12, 300)];
    expect(sampleAt(tp, 10.5, 12, out())).toMatchObject({ x: 100, mode: 'hold' });
    const edge = [s(10, 100), s(11, 100 + INTERP_TELEPORT_PX)];
    expect(sampleAt(edge, 10.5, 11, out())).toMatchObject({ x: 100 + INTERP_TELEPORT_PX / 2, mode: 'interp' });
  });

  it('(4) R ≥ mẫu cuối và R ≤ tick snapshot mới nhất → mẫu cuối, hold', () => {
    expect(sampleAt(run, 12, 12, out())).toMatchObject({ x: 122, mode: 'hold' });
    expect(sampleAt(run, 13.5, 14, out())).toMatchObject({ x: 122, mode: 'hold' });
  });

  it('(4) entity vắng ở snapshot mới nhất (mẫu cuối cũ hơn) → giữ nguyên, không ngoại suy kể cả khi bộ đệm cạn', () => {
    expect(sampleAt(run, 20, 15, out())).toMatchObject({ x: 122, y: 490, mode: 'hold' });
  });

  it('(4) keyframe của entity đứng yên (mẫu cuối trùng vị trí mẫu trước) → hold dù bộ đệm cạn (A-305)', () => {
    const rest = [s(10, 100, 500, 0, 2), s(29, 100, 500, 0, 2), s(30, 100, 500, 0, 2)];
    expect(sampleAt(rest, 31.5, 30, out())).toMatchObject({ x: 100, y: 500, mode: 'hold' });
  });

  it('(5) bộ đệm cạn, entity đổi ở snapshot mới nhất → ngoại suy theo vận tốc 2 mẫu cuối, tối đa 2 tick', () => {
    const line = [s(10, 100), s(11, 111), s(12, 122)];
    expect(sampleAt(line, 12.5, 12, out())).toMatchObject({ x: 127.5, y: 500, mode: 'extrap' });
    const capped = 122 + 11 * INTERP_EXTRAPOLATE_MAX_TICKS;
    expect(sampleAt(line, 12 + INTERP_EXTRAPOLATE_MAX_TICKS, 12, out())).toMatchObject({ x: capped, mode: 'extrap' });
    expect(sampleAt(line, 30, 12, out())).toMatchObject({ x: capped, mode: 'extrap' }); // sau 100 ms thì đứng yên
  });

  it('(5) không ngoại suy khi chỉ có 1 mẫu, 2 mẫu cách > 2 tick hoặc lệch > 96 px (đứng ở mẫu cuối, extrap)', () => {
    expect(sampleAt([s(12, 122)], 13, 12, out())).toMatchObject({ x: 122, mode: 'extrap' });
    expect(sampleAt([s(9, 100), s(12, 130)], 13, 12, out())).toMatchObject({ x: 130, mode: 'extrap' });
    expect(sampleAt([s(11, 0), s(12, 200)], 13, 12, out())).toMatchObject({ x: 200, mode: 'extrap' });
  });

  it('gọi không theo thứ tự thời gian (renderTick lùi, nhảy) cho đúng kết quả như gọi riêng; out được ghi đè', () => {
    const order = [12.5, 10.25, 11.5, 9, Number.NaN, 11];
    const fresh = order.map((r) => ({ ...sampleAt(run, r, 12, out()) }));
    const o = out();
    const reused = order.map((r) => ({ ...sampleAt(run, r, 12, o) }));
    expect(reused).toEqual(fresh);
    sampleAt([s(5, 7, 8, 0, 0)], 5, 5, o);
    expect(o).toEqual({ x: 7, y: 8, anim: 0, flags: 0, mode: 'hold' });
  });
});

describe('crossesServerJump / drawnSampleTick (A-304, A-305: snap do server hay do client)', () => {
  const tp = [s(10, 100), s(11, 111), s(12, 300), s(13, 311)]; // server đặt thẳng giữa tick 11 và 12
  /** Điểm vẽ của frame trước tại tick `tick` trên đường đi của `tp`. */
  const at = (tick: number, x = 0) => ({ tick, x, y: 500 });

  it('đi qua cặp lệch > 96 px theo cả hai chiều → do server; không qua → do client', () => {
    expect(crossesServerJump(tp, at(11.5, 105.5), 12)).toBe(true);
    expect(crossesServerJump(tp, at(12, 300), 11.5)).toBe(true);
    expect(crossesServerJump(tp, at(10, 100), 11.9)).toBe(false);
    expect(crossesServerJump(tp, at(12, 300), 13)).toBe(false);
    expect(crossesServerJump(tp, at(Number.NaN), 12)).toBe(true);
    expect(crossesServerJump(tp, at(12, 300), Number.NaN)).toBe(true);
  });

  it('tick vẽ không vượt mẫu mới nhất: mẫu đặt thẳng tới muộn (renderTick đã vượt) vẫn tính là do server', () => {
    const before = [s(10, 100), s(11, 111)];
    const prev = drawnSampleTick(before, 12.4); // đang đứng ở mẫu cuối (tick 11)
    expect(prev).toBe(11);
    const now = drawnSampleTick(tp, 12.5);
    expect(now).toBe(12.5);
    expect(crossesServerJump(tp, at(prev, 111), now)).toBe(true);
    expect(drawnSampleTick(tp, Number.NaN)).toBeNaN();
  });

  it('tick vẽ không trước mẫu đầu: renderTick lùi trước bộ đệm thì vị trí vẽ là mẫu đầu', () => {
    expect(drawnSampleTick(tp, 8.5)).toBe(10);
    // Đồng hồ lùi từ tick 12,5 về trước bộ đệm: đi ngược qua cặp 11→12 → do server; chỉ lùi trong đoạn liền → do client.
    expect(crossesServerJump(tp, at(12.5, 305.5), drawnSampleTick(tp, 8.5))).toBe(true);
    const run = [s(10, 100), s(11, 145), s(12, 190), s(13, 235)];
    expect(crossesServerJump(run, at(13, 235), drawnSampleTick(run, 8.5))).toBe(false);
  });

  it('tick vẽ của frame trước đã ra khỏi bộ đệm: điểm vẽ cũ thay cho các mẫu đã mất (frame trễ ~1 s)', () => {
    const evicted = Array.from({ length: 20 }, (_, k) => s(26 + k, 900)); // cặp 15→16 (100 → 900) đã bị đẩy ra
    expect(crossesServerJump(evicted, at(13.2, 100), 43)).toBe(true); // server đặt thẳng 800 px
    const walked = Array.from({ length: 20 }, (_, k) => s(26 + k, 160 + 5 * k)); // đi bộ 5 px/tick, không đặt thẳng
    expect(crossesServerJump(walked, at(13.2, 100), 43)).toBe(false); // frame giật do client: D-01 (b) vẫn tính
  });
});

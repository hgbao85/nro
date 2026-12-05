import type { MapRect } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import type { MinimapUpdate } from '../bridge/game-events';
import { buildMinimapUpdate, MINIMAP_UPDATE_MS, MinimapEmitter, portalMinimapPoint } from './minimap-system';

const sample: MinimapUpdate = { self: { x: 1, y: 2 }, others: [], portals: [], mapWidth: 10, mapHeight: 10 };

describe('MinimapEmitter', () => {
  it('≤ 4 lần phát mỗi giây ở 60 fps; build chỉ được gọi khi tới hạn', () => {
    expect(MINIMAP_UPDATE_MS).toBe(250);
    const emit = vi.fn();
    const build = vi.fn(() => sample);
    const m = new MinimapEmitter(emit);
    const emitTimes: number[] = [];
    for (let i = 0; i < 600; i++) {
      const now = 1_000 + (i * 1000) / 60;
      const before = emit.mock.calls.length;
      m.tick(now, build);
      if (emit.mock.calls.length > before) emitTimes.push(now);
    }
    expect(build).toHaveBeenCalledTimes(emit.mock.calls.length);
    expect(emit.mock.calls.length).toBeGreaterThanOrEqual(36);
    expect(emit.mock.calls.length).toBeLessThanOrEqual(40);
    for (const t of emitTimes) {
      expect(emitTimes.filter((u) => u >= t && u < t + 1000).length).toBeLessThanOrEqual(4);
    }
    expect(emit).toHaveBeenCalledWith(sample);
  });

  it('lần đầu phát ngay; reset() → lần kế tiếp phát ngay', () => {
    const emit = vi.fn();
    const m = new MinimapEmitter(emit, 250);
    m.tick(0, () => sample);
    m.tick(100, () => sample);
    expect(emit).toHaveBeenCalledTimes(1);
    m.reset();
    m.tick(120, () => sample);
    expect(emit).toHaveBeenCalledTimes(2);
    m.tick(369, () => sample);
    m.tick(370, () => sample);
    expect(emit).toHaveBeenCalledTimes(3);
  });
});

describe('buildMinimapUpdate', () => {
  it('đúng 1 điểm của mình, 1 điểm mỗi entity khác, 1 điểm mỗi portal (giữa cạnh dưới)', () => {
    const portal: MapRect = { x: 3776, y: 416, width: 64, height: 96 };
    expect(portalMinimapPoint(portal)).toEqual({ x: 3808, y: 512 });
    const others = new Map([
      [7, { x: 10, y: 20 }],
      [9, { x: 30, y: 40 }],
    ]);
    const p = buildMinimapUpdate({
      self: { x: 400, y: 512 },
      others: others.values(),
      portals: [portal],
      mapWidth: 3840,
      mapHeight: 640,
    });
    expect(p).toEqual({
      self: { x: 400, y: 512 },
      others: [
        { x: 10, y: 20 },
        { x: 30, y: 40 },
      ],
      portals: [{ x: 3808, y: 512 }],
      mapWidth: 3840,
      mapHeight: 640,
    });
    const alone = buildMinimapUpdate({ self: { x: 1, y: 1 }, others: [], portals: [], mapWidth: 1, mapHeight: 1 });
    expect(alone.others).toEqual([]);
    expect(alone.portals).toEqual([]);
  });
});

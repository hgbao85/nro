// Đọc và chấm D-01 / NT1-23 từ `__DW_DEBUG__.smoothness` (A-303, A-304): mọi cổng là nghiêm ngặt
// (`over === 0` của từng chỉ số, `self.snaps === 0`), phân phối chỉ là chẩn đoán.
import type { Page } from '@playwright/test';
import type { DwDebugSmoothness, DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import { readDebug, selfOf } from './game';

export interface SmoothReading {
  smoothness: DwDebugSmoothness;
  snaps: number;
  frame: number;
  now: number;
  fps: number;
  /** Map đang dựng, số `session:welcome` và số `map:enter` của màn Game (kiểm lượt hợp lệ, support/smooth-validity.ts). */
  map: DwDebugSnapshot['map'];
  welcomes: number;
  mapEnters: number;
  /** Vị trí server và vị trí đang vẽ của chính mình. */
  self: { server: { x: number; y: number }; render: { x: number; y: number } };
  /** Bộ đếm của đồng hồ vẽ (D-54, `interp.renderClock`): chỉ để báo cáo, không phải cổng. */
  renderClock: DwDebugSnapshot['interp']['renderClock'];
}

export async function readSmooth(page: Page): Promise<SmoothReading> {
  const d = await readDebug(page);
  const self = selfOf(d);
  return {
    smoothness: d.smoothness,
    snaps: self.snaps,
    frame: d.frame,
    now: d.now,
    fps: d.fps,
    map: d.map,
    welcomes: d.session.welcomes,
    mapEnters: d.transition.count,
    self: { server: self.server, render: self.render },
    renderClock: d.interp.renderClock,
  };
}

export interface Gate {
  name: string;
  value: number;
  /** Cổng đạt khi `value` thoả `limit` theo `kind`. */
  kind: 'eq' | 'gte';
  limit: number;
}

export function gatePasses(g: Gate): boolean {
  return g.kind === 'eq' ? g.value === g.limit : g.value >= g.limit;
}

/** Cổng NT1-23 (A-303, A-304): A là người di chuyển (localhost), B là người quan sát (127.0.0.1). */
export function nt123Gates(a: SmoothReading, b: SmoothReading): Gate[] {
  const sa = a.smoothness;
  const sb = b.smoothness;
  return [
    { name: 'B interpDelayMs.over (ngoài 70–130 ms)', value: sb.interpDelayMs.over, kind: 'eq', limit: 0 },
    { name: 'B interpDelayMs.count', value: sb.interpDelayMs.count, kind: 'gte', limit: 2_000 },
    { name: 'B stepPx.others.over (> 32 px)', value: sb.stepPx.others.over, kind: 'eq', limit: 0 },
    { name: 'A stepPx.self.over (> 32 px)', value: sa.stepPx.self.over, kind: 'eq', limit: 0 },
    { name: 'A self.snaps', value: a.snaps, kind: 'eq', limit: 0 },
    { name: 'A fps.over (cửa sổ < 55)', value: sa.fps.over, kind: 'eq', limit: 0 },
    { name: 'B fps.over (cửa sổ < 55)', value: sb.fps.over, kind: 'eq', limit: 0 },
    { name: 'B driftPx.others.over (> 33 px)', value: sb.driftPx.others.over, kind: 'eq', limit: 0 },
    { name: 'A driftPx.self.over (> 33 px)', value: sa.driftPx.self.over, kind: 'eq', limit: 0 },
  ];
}

/**
 * Hiệu số `over`/`count` (và số frame đo, số frame bỏ vì gián đoạn) giữa hai lần đọc (cửa sổ 2 phút) — chẩn đoán và
 * kiểm lượt hợp lệ (support/smooth-validity.ts), không thay cổng.
 */
export function windowDelta(before: SmoothReading, after: SmoothReading): Record<string, number> {
  const d = (x: { over: number; count: number }, y: { over: number; count: number }) => ({
    over: y.over - x.over,
    count: y.count - x.count,
  });
  const b = before.smoothness;
  const a = after.smoothness;
  const sameRun = a.sinceMs === b.sinceMs;
  const flat: Record<string, number> = {
    sameRun: sameRun ? 1 : 0,
    snaps: after.snaps - before.snaps,
    frames: a.frames - b.frames,
    'excluded.spawn': a.excluded.spawn - b.excluded.spawn,
    'excluded.teleport': a.excluded.teleport - b.excluded.teleport,
  };
  const pairs: Array<[string, { over: number; count: number }, { over: number; count: number }]> = [
    ['interpDelayMs', b.interpDelayMs, a.interpDelayMs],
    ['stepSelf', b.stepPx.self, a.stepPx.self],
    ['stepOthers', b.stepPx.others, a.stepPx.others],
    ['driftSelf', b.driftPx.self, a.driftPx.self],
    ['driftOthers', b.driftPx.others, a.driftPx.others],
    ['fps', b.fps, a.fps],
  ];
  for (const [label, x, y] of pairs) {
    const v = d(x, y);
    flat[`${label}.over`] = v.over;
    flat[`${label}.count`] = v.count;
  }
  return flat;
}

/** Số mẫu vi phạm (`over`) của từng chỉ số D-01 trên một trang, cho báo cáo trang khựng (support/stall-report.ts). */
export function overCounts(r: SmoothReading): Record<string, number> {
  const s = r.smoothness;
  return {
    delay: s.interpDelayMs.over,
    stepSelf: s.stepPx.self.over,
    stepOthers: s.stepPx.others.over,
    fps: s.fps.over,
    driftSelf: s.driftPx.self.over,
    driftOthers: s.driftPx.others.over,
  };
}

/** Vi phạm (50 đầu tiên) chia theo trước/trong cửa sổ đo (`now` của trang). */
export function splitViolations(r: SmoothReading, windowStartNow: number): { before: number; within: number } {
  let before = 0;
  let within = 0;
  for (const v of r.smoothness.violations) {
    if (v.now < windowStartNow) before += 1;
    else within += 1;
  }
  return { before, within };
}

// Số đo bổ sung của D-01 CHỈ ĐỂ BÁO CÁO cho e2e/smoothness.spec.ts (TEST_PLAN mục 5.6.1; `smoothness.extras` của bộ đo
// trong client): frame cạn dữ liệu và quãng dài nhất, lệch lúc nhảy/rơi kèm anim, mẫu `interpDelayMs` âm, frame bị loại
// theo A-304 so với sự kiện gián đoạn thật. Sự kiện thật đếm trong log frame của Playwright (`recordSocketFrames`, phía
// tiến trình test, không thêm việc cho trang): người chơi trong `entity:spawn`, và "teleport" = hai mẫu server liên
// tiếp của một eid lệch > 96 px (INTERP_TELEPORT_PX, quy tắc `crossesServerJump` của client). Cửa sổ theo index frame,
// gần đúng vài frame ở hai mép (Playwright giao frame trễ hơn trang). Đồng hồ vẽ (D-54): bộ đếm `interp.renderClock` và
// độ trễ theo đích `extras.targetDelay` (điều công thức cũ đã đo). Mọi số ghi vào perf-summary.json không có ngưỡng.
import type { TestInfo } from '@playwright/test';
import type { MachineLoad } from './machine-load';
import { sharedGame } from './shared';
import { recordPerf, recordPerfData } from './sla';
import type { SmoothReading } from './smoothness';
import { despawnEids, type SocketFrame } from './socket-frames';

const TELEPORT_PX = 3 * sharedGame.TILE_SIZE; // = INTERP_TELEPORT_PX của client (96)

export interface RealDiscontinuities {
  spawns: number;
  teleports: number;
}

function numberAt(v: unknown, i: number): number | null {
  const x = Array.isArray(v) ? (v as unknown[])[i] : undefined;
  return typeof x === 'number' ? x : null;
}

/** Vị trí [eid, x, y] của người chơi trong frame `entity:spawn` hoặc tuple entity của `world:snapshot`. */
function positionsOf(f: SocketFrame): [number, number, number][] {
  const out: [number, number, number][] = [];
  if (f.event === 'entity:spawn') {
    const list = (f.args[0] as { entities?: unknown } | undefined)?.entities;
    for (const e of Array.isArray(list) ? (list as unknown[]) : []) {
      const { eid, x, y } = (e ?? {}) as { eid?: unknown; x?: unknown; y?: unknown };
      if (typeof eid === 'number' && typeof x === 'number' && typeof y === 'number') out.push([eid, x, y]);
    }
  } else if (f.event === 'world:snapshot') {
    const tuples = Array.isArray(f.args[0]) ? (f.args[0] as unknown[])[3] : undefined;
    for (const t of Array.isArray(tuples) ? (tuples as unknown[]) : []) {
      const [eid, x, y] = [numberAt(t, 0), numberAt(t, 1), numberAt(t, 2)];
      if (eid !== null && x !== null && y !== null) out.push([eid, x, y]);
    }
  }
  return out;
}

/** Sự kiện gián đoạn thật mà trang nhận trong [`from`, `to`) (index frame); mẫu trước `from` chỉ làm mốc so sánh. */
export function realDiscontinuities(frames: readonly SocketFrame[], from: number, to: number): RealDiscontinuities {
  const last = new Map<number, [number, number]>();
  let spawns = 0;
  let teleports = 0;
  for (const f of frames) {
    if (f.index >= to) break;
    if (f.dir !== 'received' || f.type !== 'event') continue;
    const inWindow = f.index >= from;
    if (f.event === 'entity:despawn') {
      for (const eid of despawnEids(f)) last.delete(eid);
      continue;
    }
    for (const [eid, x, y] of positionsOf(f)) {
      const prev = last.get(eid);
      if (f.event === 'entity:spawn') {
        if (inWindow) spawns += 1;
      } else if (prev !== undefined && inWindow && Math.hypot(x - prev[0], y - prev[1]) > TELEPORT_PX) {
        teleports += 1;
      }
      last.set(eid, [x, y]);
    }
  }
  return { spawns, teleports };
}

function animName(id: number | null): string {
  if (id === null) return '—';
  return Object.entries(sharedGame.AnimId).find(([, v]) => v === id)?.[0] ?? String(id);
}

const round1 = (v: number | null): number | null => (v === null ? null : Math.round(v * 10) / 10);

export interface ExtrasPage {
  label: 'A' | 'B';
  before: SmoothReading;
  after: SmoothReading;
  real: RealDiscontinuities;
}

/** Ghi extras của từng trang thành dòng tham khảo của bảng số đo và một khối `perf-data:` trong perf-summary.json. */
export async function recordSmoothExtras(
  testInfo: TestInfo,
  pages: readonly ExtrasPage[],
  load: MachineLoad,
): Promise<void> {
  const data: Record<string, unknown> = {};
  for (const { label, before, after, real } of pages) {
    const x = after.smoothness.extras;
    const ex = after.smoothness.excluded;
    const exBefore = before.smoothness.excluded;
    const window = {
      spawn: ex.spawn - exBefore.spawn,
      teleport: ex.teleport - exBefore.teleport,
      realSpawns: real.spawns,
      realTeleports: real.teleports,
    };
    data[label] = {
      extras: x,
      excluded: ex,
      excludedInWindow: window,
      events: { welcomes: after.welcomes, mapEnters: after.mapEnters },
      driftOthers: after.smoothness.driftPx.others,
      renderClock: { before: before.renderClock, after: after.renderClock },
    };
    const neg = x.negativeDelay;
    const rows: { name: string; value: number | null; unit: string; note?: string }[] = [
      {
        name: `NT1-23 tham khảo: ${label} frame cạn dữ liệu (renderTick vượt snapshot)`,
        value: x.starved.frames,
        unit: 'frame',
        note: `${x.starved.stretches} quãng; trên ${after.smoothness.frames} frame đo`,
      },
      { name: `NT1-23 tham khảo: ${label} quãng cạn dữ liệu dài nhất`, value: round1(x.starved.longestMs), unit: 'ms' },
      {
        name: `NT1-23 tham khảo: ${label} mẫu interpDelayMs âm`,
        value: neg.count,
        unit: 'mẫu',
        note:
          `lúc đang đo ${neg.measuring}; nhỏ nhất ${round1(neg.minMs) ?? '—'} ms, ` +
          `${round1(neg.minSinceResetMs) ?? '—'} ms sau lần đặt lại`,
      },
      {
        name: `NT1-23 tham khảo: ${label} frame bị loại A-304 trong cửa sổ`,
        value: window.spawn + window.teleport,
        unit: 'frame',
        note:
          `spawn ${window.spawn} (thật ${real.spawns}), teleport ${window.teleport} (thật ${real.teleports}); ` +
          `cả lượt: welcome ${ex.welcome}/${after.welcomes}, map:enter ${ex.mapEnter}/${after.mapEnters}`,
      },
    ];
    const rc = after.renderClock;
    const td = x.targetDelay;
    rows.push(
      {
        name: `NT1-23 tham khảo: ${label} độ trễ theo đích (công thức cũ) ngoài 70–130 ms`,
        value: td.outside70_130,
        unit: 'mẫu',
        note: `nhỏ nhất ${round1(td.min) ?? '—'} ms; trên ${after.smoothness.interpDelayMs.count} mẫu (a)`,
      },
      {
        name: `NT1-23 tham khảo: ${label} đồng hồ vẽ nhảy tới trần`,
        value: rc.jumps - before.renderClock.jumps,
        unit: 'lần',
        note:
          `trong cửa sổ; cả lượt ${rc.jumps} lần, lớn nhất ${rc.jumpMaxTicks.toFixed(2)} tick; ` +
          `đứng ở sàn ${rc.holds} lần (${Math.round(rc.holdMs)} ms), hãm ${Math.round(rc.brakeMs)} ms, ` +
          `neo ${rc.anchors} lần`,
      },
    );
    const air = label === 'A' ? x.driftAirPx.self : x.driftAirPx.others;
    rows.push({
      name: `NT1-23 tham khảo: ${label} lệch lúc nhảy/rơi ${label === 'A' ? 'của mình' : 'người khác'} lớn nhất`,
      value: round1(air.maxPx),
      unit: 'px',
      note: `anim ${animName(air.anim)}, |Δy| ${round1(air.dyPx) ?? '—'} px, ${air.count} mẫu`,
    });
    for (const row of rows) await recordPerf(testInfo, { ...row, load });
  }
  await recordPerfData(testInfo, 'NT1-23 extras (chỉ báo cáo)', data);
}

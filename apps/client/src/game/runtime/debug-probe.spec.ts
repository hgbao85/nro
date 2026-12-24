// DebugProbe (D-18, C4.2, ARCHITECTURE.md mục 9.2, 16.3; TC-P1-WLD-11): số đo lệch của mình (D-01 d) lấy
// `self.predicted` ↔ `self.server`, không phải vị trí đang vẽ ↔ server; bước (D-01 b) vẫn đo trên vị trí đang vẽ.
// Mỗi lần `snapCount` tăng thì ghi một mục `violationLog.snap` (chỉ báo cáo, QA-P1-18).
import { createPlayerState, EntityFlags, type PlayerPhysicsState } from '@dw/shared';
import { describe, expect, it, vi } from 'vitest';
import type { DebugSink, DwDebugSnapshot } from '../debug/debug-types';
import { DebugProbe, type ProbeFrameInput } from './debug-probe';
import type { SceneFrameInfo } from './debug-recorder';
import { SMOOTHNESS_WARMUP_MS } from './smoothness-meter';

const SERVER = { x: 1_000, y: 512 };
const SCENE: SceneFrameInfo = {
  camera: null,
  parallax: null,
  mapW: 100,
  mapH: 50,
  textureCount: 0,
  fps: 60,
  views: { active: 0, pooled: 0 },
};

/** Đứng đất, đứng yên (anim IDLE): trạng thái ổn định của D-01 (d). */
const standing = (x: number): PlayerPhysicsState => ({ ...createPlayerState(x, SERVER.y), grounded: true });

interface SnapState {
  count: number;
  errPx: number | null;
}

function frameInput(now: number, predictedX: number, renderX: number, snap?: SnapState): ProbeFrameInput {
  return {
    now,
    scene: SCENE,
    enter: null,
    mapBuilt: true,
    latestSnapshotTick: 0,
    clock: {
      serverTickNow: () => 0,
      arrivalTick: () => 0,
      renderTick: () => Number.NaN,
      renderClockStats: () => ({ jumps: 0, jumpMaxTicks: 0, holds: 0, holdMs: 0, brakeMs: 0, anchors: 0 }),
      pingMs: () => null,
    },
    prediction: {
      predicted: standing(predictedX),
      server: SERVER,
      serverFlags: EntityFlags.GROUNDED,
      ackSeq: 0,
      pendingCount: 0,
      corrections: 0,
      correctionsOver2Px: 0,
      recentStepY: [],
      snapCount: snap?.count ?? 0,
      lastSnapErrPx: snap?.errPx ?? null,
    },
    self: { eid: 1, textureKey: null, nameplate: '', render: { x: renderX, y: SERVER.y } },
    showNames: false,
    remote: {
      store: { get: () => undefined, latestSnapshotTick: 0 },
      interpolation: { forEach: () => undefined, renderTick: Number.NaN },
      roster: { get: () => undefined, pendingCount: 0 },
    },
    transition: {
      timings: { mapEnterAt: null, readyAckAt: null, fadeInDoneAt: null, loadMs: null, buildMs: null },
      phase: 'shown',
      count: 1,
    },
    connection: 'active',
    socketErrors: 0,
    audio: {
      unlocked: false,
      music: null,
      musicVolume: 0,
      sfxVolume: 0,
      sfxPlayed: 0,
      musicGain: 0,
      sfxGain: 0,
    },
  };
}

function run(predictedX: number, renderX: number): DwDebugSnapshot['smoothness'] {
  const frames: DwDebugSnapshot[] = [];
  const sink: DebugSink = { record: (f) => frames.push(f), detach: vi.fn() };
  const probe = new DebugProbe(sink, { renderTick: () => Number.NaN, targetTick: () => Number.NaN });
  probe.onWelcome(false, 0);
  for (let now = 0; now <= SMOOTHNESS_WARMUP_MS + 1_000; now += 16) probe.record(frameInput(now, predictedX, renderX));
  const last = frames.at(-1);
  if (last === undefined) throw new Error('không có khung debug');
  return last.smoothness;
}

describe('DebugProbe: lệch của mình (D-01 d)', () => {
  it('đo self.predicted ↔ self.server (20 px), không phải vị trí đang vẽ ↔ server (28 px)', () => {
    const s = run(SERVER.x + 20, SERVER.x + 28);
    expect(s.measuring).toBe(true);
    expect(s.driftPx.self.count).toBeGreaterThan(0);
    expect(s.driftPx.self).toMatchObject({ min: 20, max: 20, over: 0 });
    expect(s.stepPx.self).toMatchObject({ max: 0, over: 0 }); // bước đo trên vị trí đang vẽ (đứng yên)
  });

  it('dự đoán lệch 40 px mà vị trí vẽ sát server → vi phạm lệch của mình; ngược lại thì không', () => {
    const over = run(SERVER.x + 40, SERVER.x + 2);
    expect(over.driftPx.self).toMatchObject({ max: 40 });
    expect(over.driftPx.self.over).toBe(over.driftPx.self.count);
    expect(over.violations[0]).toMatchObject({ metric: 'drift', subject: 'self', value: 40 });
    const fine = run(SERVER.x + 2, SERVER.x + 40);
    expect(fine.driftPx.self).toMatchObject({ max: 2, over: 0 });
    expect(fine.violations).toEqual([]);
  });
});

describe('DebugProbe: reconcile đặt thẳng → violationLog.snap (chỉ báo cáo)', () => {
  it('ghi một mục mỗi lần snapCount tăng: count, sai lệch, frame, mốc giờ, có trong 2 s khởi động hay không', () => {
    const frames: DwDebugSnapshot[] = [];
    const sink: DebugSink = { record: (f) => frames.push(f), detach: vi.fn() };
    const probe = new DebugProbe(sink, { renderTick: () => Number.NaN, targetTick: () => Number.NaN });
    probe.onWelcome(false, 0);
    const snap: SnapState = { count: 0, errPx: null };
    const x = SERVER.x;
    for (let now = 0; now <= SMOOTHNESS_WARMUP_MS + 1_000; now += 16) {
      if (now === 160) Object.assign(snap, { count: 1, errPx: 70 }); // trong 2 s khởi động
      if (now === SMOOTHNESS_WARMUP_MS + 400) Object.assign(snap, { count: 3, errPx: 90 }); // hai lần giữa hai frame
      probe.record(frameInput(now, x, x, snap));
    }
    const log = frames.at(-1)?.smoothness.violationLog.snap ?? [];
    expect(log).toHaveLength(2);
    expect(log[0]).toMatchObject({ count: 1, errPx: 70, measuring: false, frame: 11, at: 160 });
    expect(log[0]?.epochMs).toBe(performance.timeOrigin + 160);
    expect(log[1]).toMatchObject({ count: 3, errPx: 90, measuring: true, at: SMOOTHNESS_WARMUP_MS + 400 });
    expect(frames.at(-1)?.self?.snaps).toBe(3);
  });
});

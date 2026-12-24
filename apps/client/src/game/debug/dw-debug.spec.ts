// @vitest-environment jsdom
// Biến debug của dev (D-18, ARCHITECTURE.md mục 16.3): getter trả bản sao đóng băng của khung vừa ghi, không ghi đè
// được; detach gỡ biến.
import { afterEach, describe, expect, it } from 'vitest';
import type { DwDebugDistribution, DwDebugSnapshot } from './debug-types';
import { EMPTY_SMOOTH_EXTRAS } from '../runtime/smoothness-extras';
import { EMPTY_VIOLATION_LOG } from '../runtime/violation-log';
import { installDwDebug } from './dw-debug';

const KEY = '__DW_DEBUG__';
const read = (): unknown => Reflect.get(window, KEY);
const DIST: DwDebugDistribution = { count: 1, min: 3, max: 3, mean: 3, p05: 3, p50: 3, p95: 3, over: 0 };

function frame(x: number): DwDebugSnapshot {
  return {
    map: { mapId: 'dawn_village', instanceId: 'dawn_village:1' },
    tick: 100,
    renderTick: 98,
    latestSnapshotTick: 100,
    self: {
      eid: 1,
      predicted: { x, y: 512 },
      server: { x, y: 512 },
      ackSeq: 4,
      pendingInputs: 1,
      corrections: 0,
      correctionsOver2Px: 0,
      textureKey: 'char_human_h0_c0_o0_g0',
      anim: 0,
      flags: 2,
      recentStepY: [512, 512],
      render: { x, y: 512 },
      nameplate: 'A · Cấp 1',
      nameplateVisible: true,
      snaps: 0,
    },
    entities: [
      {
        eid: 2,
        name: 'B',
        level: 1,
        x: 10,
        y: 20,
        serverX: 10,
        serverY: 20,
        anim: 0,
        flags: 0,
        mode: 'hold',
        textureKey: null,
        nameplate: 'B · Cấp 1',
        nameplateVisible: false,
      },
    ],
    fps: 60,
    pingMs: null,
    transition: { mapEnterAt: 1, readyAckAt: 2, fadeInDoneAt: 3, loadMs: 4, buildMs: 5, phase: 'shown', count: 1 },
    textureCount: 9,
    connection: 'active',
    socketErrors: 0,
    camera: { scrollX: 0, scrollY: 0, viewW: 1138, viewH: 640, zoom: 1.2, mapW: 3840, mapH: 640 },
    parallax: { far: { x: 0, y: 0, w: 1138, h: 640 }, near: { x: 0, y: 320, w: 1138, h: 320 }, skyFillH: 0 },
    audio: {
      unlocked: false,
      music: null,
      musicVolume: 0.5,
      sfxVolume: 0.8,
      sfxPlayed: 0,
      musicGain: null,
      sfxGain: null,
    },
    frame: 3,
    now: 1_234,
    views: { active: 1, pooled: 31, pendingTextures: 0 },
    interp: {
      bufferMs: 80,
      lastDelayMs: 95,
      renderClock: { jumps: 1, jumpMaxTicks: 0.5, holds: 2, holdMs: 30, brakeMs: 45, anchors: 1 },
    },
    session: { welcomes: 1, resumed: false, enter: null },
    smoothness: {
      sinceMs: 0,
      measuring: true,
      frames: 1,
      interpDelayMs: DIST,
      interpDelayFrameMs: DIST,
      stepPx: { self: DIST, others: DIST },
      driftPx: { self: DIST, others: DIST },
      fps: DIST,
      excluded: { spawn: 0, teleport: 0, welcome: 1, mapEnter: 1 },
      modes: { interp: 1, hold: 0, extrap: 0, snap: 0 },
      violations: [{ metric: 'step', subject: 'self', value: 40, frame: 3, now: 1_234 }],
      violationLog: {
        ...EMPTY_VIOLATION_LOG,
        fps: [
          {
            fps: 6.5,
            frames: 7,
            startAt: 200,
            endAt: 1_234,
            startEpochMs: 1_000_200,
            endEpochMs: 1_001_234,
            longestGapMs: 900,
            longestGapEndAt: 1_200,
            before: { medianMs: 10, intervals: 199 },
            after: null,
            frame: 3,
          },
        ],
      },
      extras: EMPTY_SMOOTH_EXTRAS,
    },
  };
}

describe('installDwDebug', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, KEY);
  });

  it('trước khung đầu tiên trả null; sau đó trả bản sao của khung vừa ghi', () => {
    const sink = installDwDebug();
    expect(read()).toBeNull();
    const f = frame(400);
    sink.record(f);
    const got = read() as DwDebugSnapshot;
    expect(got).toEqual(f);
    expect(got).not.toBe(f);
    sink.record(frame(420));
    expect((read() as DwDebugSnapshot).self?.predicted.x).toBe(420);
  });

  it('bản sao đóng băng sâu: gán trong strict mode ném lỗi, khung gốc không đổi', () => {
    const sink = installDwDebug();
    const f = frame(400);
    sink.record(f);
    const got = read() as DwDebugSnapshot;
    expect(Object.isFrozen(got)).toBe(true);
    expect(Object.isFrozen(got.self?.predicted)).toBe(true);
    expect(Object.isFrozen(got.entities)).toBe(true);
    expect(Object.isFrozen(got.smoothness.violations[0])).toBe(true);
    expect(Object.isFrozen(got.smoothness.violationLog.fps[0]?.before)).toBe(true);
    expect(Object.isFrozen(got.self?.recentStepY)).toBe(true);
    expect(() => {
      (got as { fps: number }).fps = 1;
    }).toThrow(TypeError);
    expect(() => {
      (got.self?.predicted as { x: number }).x = 0;
    }).toThrow(TypeError);
    expect(Object.isFrozen(f)).toBe(false);
    expect(f.fps).toBe(60);
  });

  it('không ghi đè được biến toàn cục (chỉ có getter)', () => {
    installDwDebug();
    expect(() => Reflect.set(window, KEY, 1)).not.toThrow();
    expect(Reflect.set(window, KEY, 1)).toBe(false);
    expect(read()).toBeNull();
  });

  it('detach gỡ biến', () => {
    const sink = installDwDebug();
    sink.record(frame(1));
    sink.detach();
    expect(KEY in window).toBe(false);
    expect(read()).toBeUndefined();
  });
});

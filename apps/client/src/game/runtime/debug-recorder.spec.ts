// buildDebugFrame (C4.1, A-315): trường mới của `__DW_DEBUG__` — frame, now, views, interp (kèm bộ đếm của đồng hồ vẽ,
// D-54), session, smoothness; self.render/nameplate/nameplateVisible/snaps; entities[].x/y là vị trí ĐÃ NỘI SUY,
// serverX/Y là mẫu server mới nhất, cùng level/mode/textureKey/nameplate/nameplateVisible; renderTick đọc từ đồng hồ.
import { AnimId, createPlayerState, EntityFlags, type Appearance, type EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterTextureKey, type CharacterTextureKey } from '../assets/texture-keys';
import type { DwDebugRenderClock, DwDebugSmoothness } from '../debug/debug-types';
import { buildDebugFrame, type DebugFrameInput, type SceneFrameInfo } from './debug-recorder';
import { RemotePresenter } from './remote-presenter';
import { EMPTY_SMOOTH_EXTRAS } from './smoothness-extras';
import { EMPTY_VIOLATION_LOG } from './violation-log';

const G = EntityFlags.GROUNDED;
const spawnOf = (eid: number, hairStyle: number, x: number): EntitySpawn => ({
  eid,
  kind: 'player',
  name: `P${eid}`,
  race: 'BLOOD',
  level: eid + 1,
  appearance: { gender: 'MALE', hairStyle, hairColor: 0, outfitColor: 0 },
  x,
  y: 500,
  anim: AnimId.RUN,
  flags: G,
});

const SCENE: SceneFrameInfo = {
  camera: null,
  parallax: null,
  mapW: 100,
  mapH: 50,
  textureCount: 40,
  fps: 60,
  views: { active: 2, pooled: 30 },
};

const RENDER_CLOCK: DwDebugRenderClock = { jumps: 2, jumpMaxTicks: 1, holds: 3, holdMs: 40, brakeMs: 60, anchors: 1 };
const EMPTY_DIST = { count: 0, min: null, max: null, mean: null, p05: null, p50: null, p95: null, over: 0 };
const SMOOTH: DwDebugSmoothness = {
  sinceMs: 5,
  measuring: false,
  frames: 0,
  interpDelayMs: EMPTY_DIST,
  interpDelayFrameMs: EMPTY_DIST,
  stepPx: { self: EMPTY_DIST, others: EMPTY_DIST },
  driftPx: { self: EMPTY_DIST, others: EMPTY_DIST },
  fps: EMPTY_DIST,
  excluded: { spawn: 0, teleport: 0, welcome: 1, mapEnter: 1 },
  modes: { interp: 0, hold: 0, extrap: 0, snap: 0 },
  violations: [],
  violationLog: EMPTY_VIOLATION_LOG,
  extras: EMPTY_SMOOTH_EXTRAS,
};

function presenterWith3(): RemotePresenter {
  const presenter = new RemotePresenter({
    clock: { renderTick: () => 10.5, renderJumps: () => 0 },
    textures: {
      has: () => false,
      acquire: (race: EntitySpawn['race'], a: Appearance): CharacterTextureKey => characterTextureKey(race, a),
      release: () => undefined,
    },
    text: { nameplate: (n, l) => `${n} [${l}]` },
  });
  presenter.store.spawn({ tick: 10, entities: [spawnOf(1, 0, 100), spawnOf(2, 1, 200), spawnOf(3, 2, 300)] });
  presenter.store.applySnapshot(11, [
    [1, 120, 500, AnimId.RUN, G],
    [2, 210, 490, AnimId.JUMP, 0],
  ]);
  presenter.update(1_000); // R = 10,5; ngân sách 2 texture: eid 3 còn chờ
  return presenter;
}

function input(over: Partial<DebugFrameInput> = {}): DebugFrameInput {
  const predicted = createPlayerState(400, 512, 'left');
  return {
    frame: 7,
    now: 1_000,
    scene: SCENE,
    enter: {
      mapId: 'dawn_village',
      instanceId: 'dawn_village:1',
      mapVersion: 1,
      spawn: { x: 400, y: 512, facing: 'left' },
      reason: 'login',
    },
    mapBuilt: true,
    latestSnapshotTick: 11,
    clock: {
      serverTickNow: () => 12.4,
      arrivalTick: () => 12.3,
      renderTick: () => 10.5,
      renderClockStats: () => RENDER_CLOCK,
      pingMs: () => 9,
    },
    prediction: {
      predicted,
      server: { x: 398, y: 512 },
      ackSeq: 4,
      pendingCount: 1,
      corrections: 2,
      correctionsOver2Px: 1,
      recentStepY: [512],
      snapCount: 3,
    },
    self: { eid: 1_000, textureKey: 'char_human_h0_c0_o0_g0', nameplate: 'Mai [3]', render: { x: 401.5, y: 512 } },
    showNames: true,
    remote: presenterWith3(),
    transition: {
      timings: { mapEnterAt: 1, readyAckAt: 2, fadeInDoneAt: 3, loadMs: 4, buildMs: 5 },
      phase: 'shown',
      count: 1,
    },
    connection: 'active',
    socketErrors: 0,
    audio: {
      unlocked: true,
      music: 'bgm_village',
      musicVolume: 0.5,
      sfxVolume: 0.8,
      sfxPlayed: 2,
      musicGain: 0.5,
      sfxGain: 0.8,
    },
    session: { welcomes: 1, resumed: false, enter: null },
    smoothness: SMOOTH,
    lastDelayMs: 96,
    ...over,
  };
}

describe('buildDebugFrame', () => {
  it('entities: x/y đã nội suy, serverX/Y mẫu mới nhất; level, mode, textureKey (null khi chờ), nameplate', () => {
    const f = buildDebugFrame(input());
    expect(f.entities).toEqual([
      {
        eid: 1,
        name: 'P1',
        level: 2,
        x: 110,
        y: 500,
        serverX: 120,
        serverY: 500,
        anim: AnimId.RUN,
        flags: G,
        mode: 'interp',
        textureKey: 'char_blood_h0_c0_o0_g0',
        nameplate: 'P1 [2]',
        nameplateVisible: true,
      },
      expect.objectContaining({
        eid: 2,
        x: 205,
        y: 495,
        serverX: 210,
        serverY: 490,
        textureKey: 'char_blood_h1_c0_o0_g0',
      }),
      expect.objectContaining({
        eid: 3,
        x: 300,
        serverX: 300,
        mode: 'hold',
        textureKey: null,
        nameplateVisible: false,
      }),
    ]);
  });

  it('self: render, nameplate, nameplateVisible theo "hiện tên", snaps; null khi map chưa dựng', () => {
    const f = buildDebugFrame(input());
    expect(f.self).toMatchObject({
      eid: 1_000,
      predicted: { x: 400, y: 512 },
      server: { x: 398, y: 512 },
      render: { x: 401.5, y: 512 },
      nameplate: 'Mai [3]',
      nameplateVisible: true,
      snaps: 3,
    });
    const hidden = buildDebugFrame(input({ showNames: false }));
    expect(hidden.self?.nameplateVisible).toBe(false);
    expect(hidden.entities.every((e) => !e.nameplateVisible)).toBe(true);
    expect(buildDebugFrame(input({ mapBuilt: false })).self).toBeNull();
  });

  it('frame, now, views (+ texture chờ), interp, session, smoothness, audio gains', () => {
    const f = buildDebugFrame(input());
    expect(f.frame).toBe(7);
    expect(f.now).toBe(1_000);
    expect(f.views).toEqual({ active: 2, pooled: 30, pendingTextures: 1 });
    expect(f.interp.bufferMs).toBeCloseTo((12.3 - 10.5) * 50, 9);
    expect(f.interp.lastDelayMs).toBe(96);
    expect(f.interp.renderClock).toEqual(RENDER_CLOCK);
    expect(f.renderTick).toBe(10.5);
    expect(f.session).toEqual({ welcomes: 1, resumed: false, enter: null });
    expect(f.smoothness).toBe(SMOOTH);
    expect(f.audio).toMatchObject({ musicGain: 0.5, sfxGain: 0.8 });
    expect(buildDebugFrame(input({ mapBuilt: false })).interp.bufferMs).toBeNull();
    const nan = input({ clock: { ...input().clock, arrivalTick: () => Number.NaN } });
    expect(buildDebugFrame(nan).interp.bufferMs).toBeNull();
  });
});

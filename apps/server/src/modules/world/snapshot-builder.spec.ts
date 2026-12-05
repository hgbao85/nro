import { createPlayerState, SNAPSHOT_KEYFRAME_TICKS, WorldSnapshotStrictSchema } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { MapInstance } from './map-instance';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import { buildSnapshot } from './snapshot-builder';

const maps = new MapService(readMapSources());
const proc = new InputProcessor(inputProcessorOptions(30));
let nextEid = 1;

function place(inst: MapInstance, x: number, y: number, eid = nextEid++): PlayerEntity {
  const e = createPlayerEntity({
    eid,
    accountId: `acc-${eid}`,
    characterId: `chr-${eid}`,
    profile: {
      name: `Nguoi${eid}`,
      race: 'BLOOD',
      appearance: { gender: 'MALE', hairStyle: 1, hairColor: 2, outfitColor: 0 },
    },
    level: 1,
    exp: 0n,
    hp: 100,
    ki: 100,
    power: 0n,
    potential: 0n,
    gold: 0n,
    points: { hp: 0, ki: 0, atk: 0, def: 0 },
    playTimeBaseSec: 0,
    nowMs: 0,
    instance: inst,
    phys: createPlayerState(x, y, 'right'),
    input: proc.createState(0),
    saveOffsetTick: 0,
  });
  e.lifecycle = 'ACTIVE';
  inst.add(e);
  return e;
}

/** Giả lập bước 2 của outbound: đưa `t` vào tầm của `me` như vừa gửi spawn ở `tick`. */
function seen(me: PlayerEntity, t: PlayerEntity, tick: number): void {
  me.view.aoi.add(t.eid);
  me.view.lastSent.set(t.eid, { x: Math.round(t.phys.x), y: Math.round(t.phys.y), anim: t.anim, flags: t.flags, tick });
}

function setup(): { inst: MapInstance; me: PlayerEntity; other: PlayerEntity } {
  const inst = new MapInstance(maps.get('windy_meadow'), 1);
  const me = place(inst, 1000.123, 640);
  const other = place(inst, 1200, 640);
  seen(me, other, 100);
  return { inst, me, other };
}

describe('buildSnapshot (PROTOCOL.md mục 6.4)', () => {
  it('self round2, ackSeq = lastProcessedSeq, entity không đổi thì vắng mặt', () => {
    const { inst, me } = setup();
    me.phys = { ...me.phys, vx: 219.996, vy: -0.004 };
    me.input.lastProcessedSeq = 1532;
    const snap = buildSnapshot(me.view, me, inst, 101);
    expect(snap).toEqual([101, 1532, [1000.12, 640, 220, 0, me.flags & 3], []]);
    expect(WorldSnapshotStrictSchema.safeParse(snap).success).toBe(true);
  });

  it('chỉ gửi entity đổi so với lần gửi cho chính người này; lastSent cập nhật', () => {
    const { inst, me, other } = setup();
    other.phys = { ...other.phys, x: 1210.6 };
    other.anim = 2;
    const snap = buildSnapshot(me.view, me, inst, 101);
    expect(snap[3]).toEqual([[other.eid, 1211, 640, 2, other.flags]]);
    expect(me.view.lastSent.get(other.eid)).toEqual({ x: 1211, y: 640, anim: 2, flags: other.flags, tick: 101 });
    // Lệch dưới 0.5 px sau làm tròn: không đổi → không gửi.
    other.phys = { ...other.phys, x: 1210.9 };
    expect(buildSnapshot(me.view, me, inst, 102)[3]).toEqual([]);
  });

  it('trạng thái dừng cuối cùng luôn được gửi, sau đó im lặng tới keyframe', () => {
    const { inst, me, other } = setup();
    other.anim = 2;
    other.phys = { ...other.phys, x: 1211 };
    expect(buildSnapshot(me.view, me, inst, 101)[3]).toHaveLength(1);
    other.anim = 0; // dừng ở cùng x: anim đổi → vẫn gửi
    expect(buildSnapshot(me.view, me, inst, 102)[3]).toEqual([[other.eid, 1211, 640, 0, other.flags]]);
    expect(buildSnapshot(me.view, me, inst, 103)[3]).toEqual([]);
  });

  it('keyframe: không đổi vẫn gửi lại sau 20 tick kể từ lần gửi gần nhất', () => {
    const { inst, me, other } = setup();
    for (let tick = 101; tick < 100 + SNAPSHOT_KEYFRAME_TICKS; tick += 1) {
      expect(buildSnapshot(me.view, me, inst, tick)[3]).toEqual([]);
    }
    expect(buildSnapshot(me.view, me, inst, 100 + SNAPSHOT_KEYFRAME_TICKS)[3]).toHaveLength(1);
    expect(me.view.lastSent.get(other.eid)?.tick).toBe(120);
    expect(buildSnapshot(me.view, me, inst, 121)[3]).toEqual([]);
  });

  it('không bao giờ có chính người nhận trong entities; eid không còn trong khu thì bỏ qua', () => {
    const { inst, me, other } = setup();
    seen(me, me, 0);
    inst.remove(other);
    expect(buildSnapshot(me.view, me, inst, 200)[3]).toEqual([]);
  });

  it('20 entity cùng đổi: khung `42/game,` + JSON ≤ 800 byte (D-05)', () => {
    const inst = new MapInstance(maps.get('windy_meadow'), 1);
    const me = place(inst, 4479.99, 767.99, 9_999_000);
    me.phys = { ...me.phys, vx: -219.99, vy: -620 };
    me.input.lastProcessedSeq = 4_294_967;
    for (let i = 0; i < 20; i += 1) {
      const t = place(inst, 3480 + i * 50, 700, 9_999_001 + i);
      seen(me, t, 0);
      t.phys = { ...t.phys, x: t.phys.x + 11.4, y: 767.6 };
      t.anim = 4;
      t.flags = 7;
    }
    const snap = buildSnapshot(me.view, me, inst, 1_234_567);
    expect(snap[3]).toHaveLength(20);
    expect(WorldSnapshotStrictSchema.safeParse(snap).success).toBe(true);
    expect(JSON.stringify(['world:snapshot', snap]).length + 27).toBeLessThanOrEqual(800);
  });
});

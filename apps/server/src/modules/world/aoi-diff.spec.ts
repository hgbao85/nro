import { createPlayerState } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { type AoiDiff, aoiRadiiFrom, diffAoi } from './aoi-diff';
import { MapInstance } from './map-instance';
import { createPlayerEntity, type PlayerEntity } from './player-entity';

const maps = new MapService(readMapSources());
const proc = new InputProcessor(inputProcessorOptions(30));
const RADII = aoiRadiiFrom({ AOI_RADIUS_X: 1000, AOI_RADIUS_Y: 700, AOI_HYSTERESIS_PX: 200 });
let nextEid = 1;

function place(inst: MapInstance, x: number, y: number): PlayerEntity {
  const eid = nextEid++;
  const e = createPlayerEntity({
    eid,
    accountId: `acc-${eid}`,
    characterId: `chr-${eid}`,
    profile: {
      name: `Nguoi${eid}`,
      race: 'HUMAN',
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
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
  inst.grid.upsert(e.eid, x, y);
  return e;
}

function moveTo(e: PlayerEntity, x: number, y: number): void {
  e.phys = { ...e.phys, x, y };
  e.instance.grid.upsert(e.eid, x, y);
}

function diff(observer: PlayerEntity): { entered: number[]; left: number[] } {
  const out: AoiDiff = { entered: [], left: [] };
  diffAoi(observer, observer.instance, RADII, out);
  return { entered: out.entered.map((e) => e.eid), left: out.left };
}

function setup(): { inst: MapInstance; me: PlayerEntity } {
  const inst = new MapInstance(maps.get('dawn_village'), 1);
  return { inst, me: place(inst, 400, 512) };
}

describe('diffAoi (D-09, ARCHITECTURE.md mục 10.2)', () => {
  it('bán kính đọc từ cấu hình env', () => {
    expect(RADII).toEqual({ radiusX: 1000, radiusY: 700, hysteresis: 200 });
  });

  it('vào tầm khi |dx| = 1000, chưa vào khi 1001 (hai phía)', () => {
    const { inst, me } = setup();
    const right = place(inst, 1400, 512);
    const far = place(inst, 1401, 512);
    expect(diff(me)).toEqual({ entered: [right.eid], left: [] });
    moveTo(me, 2401, 512); // far ở dx = −1000, right ở −1001
    expect(diff(me).entered).toEqual([far.eid]);
  });

  it('vào tầm khi |dy| = 700, chưa vào khi 701', () => {
    const { inst, me } = setup();
    const up = place(inst, 400, 512 - 700);
    place(inst, 450, 512 + 701);
    expect(diff(me)).toEqual({ entered: [up.eid], left: [] });
  });

  it('ra tầm khi |dx| = 1201, còn giữ khi 1200; |dy| 901 / 900', () => {
    const { inst, me } = setup();
    const a = place(inst, 1600, 512);
    const b = place(inst, 400, 512 + 900);
    me.view.aoi.add(a.eid).add(b.eid);
    expect(diff(me)).toEqual({ entered: [], left: [] });
    moveTo(a, 1601, 512);
    moveTo(b, 400, 512 - 901);
    expect(diff(me)).toEqual({ entered: [], left: [a.eid, b.eid] });
  });

  it('dao động giữa 1000 và 1200 không gây spawn/despawn lặp', () => {
    const { inst, me } = setup();
    const t = place(inst, 1400, 512);
    expect(diff(me).entered).toEqual([t.eid]);
    me.view.aoi.add(t.eid);
    for (const x of [1500, 1600, 1450, 1599, 1401, 1600, 1400]) {
      moveTo(t, x, 512);
      expect(diff(me)).toEqual({ entered: [], left: [] });
    }
  });

  it('chưa thấy mà đang ở giữa 1000 và 1200 thì không vào tầm', () => {
    const { inst, me } = setup();
    place(inst, 1500, 512);
    expect(diff(me)).toEqual({ entered: [], left: [] });
  });

  it('LOADING vô hình: không vào tầm; đang thấy mà về LOADING thì ra tầm', () => {
    const { inst, me } = setup();
    const t = place(inst, 600, 512);
    t.lifecycle = 'LOADING';
    expect(diff(me).entered).toEqual([]);
    me.view.aoi.add(t.eid);
    expect(diff(me).left).toEqual([t.eid]);
  });

  it('LINKDEAD vẫn thấy được', () => {
    const { inst, me } = setup();
    const t = place(inst, 600, 512);
    t.lifecycle = 'LINKDEAD';
    expect(diff(me).entered).toEqual([t.eid]);
  });

  it('eid đã rời khu → ra tầm', () => {
    const { inst, me } = setup();
    const t = place(inst, 600, 512);
    me.view.aoi.add(t.eid);
    inst.remove(t);
    expect(diff(me).left).toEqual([t.eid]);
  });

  it('người quan sát không bao giờ thấy chính mình; kết quả theo eid tăng dần', () => {
    const { inst, me } = setup();
    const a = place(inst, 900, 512);
    const b = place(inst, 100, 512);
    const result = diff(me);
    expect(result.entered).not.toContain(me.eid);
    expect(result.entered).toEqual([a.eid, b.eid].sort((x, y) => x - y));
  });
});

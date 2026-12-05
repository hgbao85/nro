import { createPlayerState } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import type { MapInstance } from './map-instance';
import { MapInstanceManager } from './map-instance-manager';
import { createPlayerEntity, type PlayerEntity } from './player-entity';
import { INSTANCE_EMPTY_REAP_MS } from './world.constants';

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));
let nextEid = 0;

function manager(capacity: number, maxInstances: number): MapInstanceManager {
  const config = loadConfig({
    MAP_INSTANCE_CAPACITY: String(capacity),
    MAX_INSTANCES_PER_MAP: String(maxInstances),
  });
  const m = new MapInstanceManager(maps, config);
  m.onModuleInit();
  return m;
}

function place(inst: MapInstance): PlayerEntity {
  nextEid += 1;
  const e = createPlayerEntity({
    eid: nextEid,
    accountId: `acc-${nextEid}`,
    characterId: `chr-${nextEid}`,
    profile: {
      name: `P${nextEid}`,
      race: 'HUMAN',
      appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
    },
    level: 1,
    exp: 0n,
    hp: 1,
    ki: 1,
    power: 0n,
    potential: 0n,
    gold: 0n,
    points: { hp: 0, ki: 0, atk: 0, def: 0 },
    playTimeBaseSec: 0,
    nowMs: 0,
    instance: inst,
    phys: createPlayerState(400, 512),
    input: processor.createState(0),
    saveOffsetTick: 0,
  });
  inst.add(e);
  return e;
}

function must(inst: MapInstance | null | undefined): MapInstance {
  if (inst === null || inst === undefined) throw new Error('thiếu khu');
  return inst;
}

describe('MapInstanceManager (ARCHITECTURE.md mục 10.1, D-38)', () => {
  it('khởi động: khu 1 của mỗi map, thứ tự MAP_IDS', () => {
    const m = manager(50, 10);
    expect(m.ordered().map((i) => i.instanceId)).toEqual(['dawn_village:1', 'windy_meadow:1']);
    expect(m.get('dawn_village:1')?.room).toBe('map:dawn_village:1');
    expect(m.get('dawn_village:2')).toBeUndefined();
  });

  it('sức chứa 2: người thứ 3 vào khu 2 (tạo mới); khu 1 còn chỗ thì luôn chọn khu 1', () => {
    const m = manager(2, 10);
    const one = must(m.reserve('dawn_village'));
    expect(one.instanceNo).toBe(1);
    place(one);
    expect(m.reserve('dawn_village')).toBe(one);
    place(one);
    const two = must(m.reserve('dawn_village'));
    expect(two.instanceId).toBe('dawn_village:2');
    expect(m.ordered().map((i) => i.instanceId)).toEqual(['dawn_village:1', 'dawn_village:2', 'windy_meadow:1']);
  });

  it('đủ số khu tối đa và khu nào cũng đầy → reserve null, canPlace false', () => {
    const m = manager(1, 2);
    place(must(m.reserve('windy_meadow')));
    place(must(m.reserve('windy_meadow')));
    expect(m.canPlace('windy_meadow')).toBe(false);
    expect(m.reserve('windy_meadow')).toBeNull();
    expect(m.canPlace('dawn_village')).toBe(true);
  });

  it('freeing: chỗ của entity sắp bị gỡ (cùng khu) được tính là trống', () => {
    const m = manager(1, 1);
    const inst = must(m.reserve('dawn_village'));
    const e = place(inst);
    expect(m.canPlace('dawn_village')).toBe(false);
    expect(m.canPlace('dawn_village', [e])).toBe(true);
    expect(m.reserve('dawn_village', [e])).toBe(inst);
  });

  it('tạo khu với số nhỏ nhất chưa dùng; thứ tự theo số, không theo chuỗi (A-211)', () => {
    const m = manager(1, 12);
    for (let i = 0; i < 11; i++) place(must(m.reserve('dawn_village')));
    const nos = m
      .ordered()
      .filter((i) => i.mapId === 'dawn_village')
      .map((i) => i.instanceNo);
    expect(nos).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const two = must(m.get('dawn_village:2'));
    const occupant = two.entitiesByEid()[0];
    if (occupant !== undefined) two.remove(occupant);
    m.reapEmpty(0);
    m.reapEmpty(INSTANCE_EMPTY_REAP_MS);
    expect(m.get('dawn_village:2')).toBeUndefined();
    const again = must(m.reserve('dawn_village'));
    expect(again.instanceNo).toBe(2);
    expect(m.ordered()[1]).toBe(again);
  });

  it('huỷ khu ≥ 2 trống liên tục 60 s; khu 1 không bao giờ bị huỷ; có người lại thì đặt lại mốc', () => {
    const m = manager(1, 3);
    const one = must(m.reserve('dawn_village'));
    const e1 = place(one);
    const two = must(m.reserve('dawn_village'));
    const e2 = place(two);
    one.remove(e1);
    two.remove(e2);
    m.reapEmpty(1_000);
    expect(two.emptySince).toBe(1_000);
    m.reapEmpty(1_000 + INSTANCE_EMPTY_REAP_MS - 1);
    expect(m.get('dawn_village:2')).toBe(two);
    two.add(e2);
    m.reapEmpty(2_000 + INSTANCE_EMPTY_REAP_MS);
    expect(two.emptySince).toBeNull();
    two.remove(e2);
    m.reapEmpty(100_000);
    m.reapEmpty(100_000 + INSTANCE_EMPTY_REAP_MS);
    expect(m.get('dawn_village:2')).toBeUndefined();
    expect(m.get('dawn_village:1')).toBe(one);
    m.reapEmpty(10_000_000);
    expect(m.get('dawn_village:1')).toBe(one);
  });

  it('MapInstance: occupancy tính LOADING; entitiesByEid sắp tăng dần; remove gỡ khỏi lưới AOI', () => {
    const m = manager(50, 10);
    const inst = must(m.get('dawn_village:1'));
    const a = place(inst);
    const b = place(inst);
    inst.remove(a);
    inst.add(a);
    expect(inst.occupancy).toBe(2);
    expect(inst.entitiesByEid().map((e) => e.eid)).toEqual([a.eid, b.eid]);
    inst.grid.upsert(b.eid, 100, 100);
    expect(inst.isVisible(b)).toBe(false);
    inst.remove(b);
    expect(inst.grid.has(b.eid)).toBe(false);
    expect(inst.get(b.eid)).toBeUndefined();
  });
});

import { createPlayerState } from '@dw/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../infra/config/load-config';
import type { CharacterPersistenceService, CharacterRuntimeSnapshot } from '../character';
import { MapService, readMapSources } from '../map';
import { InputProcessor, inputProcessorOptions } from '../movement';
import { AutosavePhase, saveSlotsFor, slotDue } from './autosave.phase';
import { MapInstance } from './map-instance';
import { PersistenceService } from './persistence.service';
import { PlayerDirectory } from './player-directory';
import { createPlayerEntity, type PlayerEntity, type PlayerLifecycle } from './player-entity';
import type { TickContext } from './tick-context';

const maps = new MapService(readMapSources());
const processor = new InputProcessor(inputProcessorOptions(30));
const inst = new MapInstance(maps.get('dawn_village'), 1);

function entity(eid: number, saveOffsetTick: number, lifecycle: PlayerLifecycle = 'ACTIVE'): PlayerEntity {
  const e = createPlayerEntity({
    eid,
    accountId: `a${eid}`,
    characterId: `c${eid}`,
    profile: {
      name: `P${eid}`,
      race: 'BLOOD',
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
    phys: createPlayerState(400 + eid, 512),
    input: processor.createState(0),
    saveOffsetTick,
  });
  e.lifecycle = lifecycle;
  return e;
}

interface Harness {
  phase: AutosavePhase;
  directory: PlayerDirectory;
  enqueued: CharacterRuntimeSnapshot[];
  add(e: PlayerEntity): PlayerEntity;
}

function harness(autosaveMs = '10000'): Harness {
  const config = loadConfig({ NODE_ENV: 'test', AUTOSAVE_INTERVAL_MS: autosaveMs });
  const directory = new PlayerDirectory();
  const enqueued: CharacterRuntimeSnapshot[] = [];
  const persistence = { enqueue: (s: CharacterRuntimeSnapshot) => enqueued.push(s) };
  const phase = new AutosavePhase(directory, persistence as unknown as PersistenceService, config);
  return {
    phase,
    directory,
    enqueued,
    add: (e) => {
      directory.add(e);
      return e;
    },
  };
}

const ctx = (tick: number): TickContext => ({
  tick,
  nowMs: tick * 50,
  snapshotDue: false,
  transfers: [],
  defer: vi.fn(),
});
const savedIds = (h: Harness): string[] => h.enqueued.map((s) => s.characterId);

describe('saveSlotsFor / slotDue', () => {
  it('SAVE_SLOTS = AUTOSAVE_INTERVAL_MS / TICK_MS, tối thiểu 1', () => {
    expect(saveSlotsFor(10_000)).toBe(200);
    expect(saveSlotsFor(1_000)).toBe(20);
    expect(saveSlotsFor(10)).toBe(1);
  });

  it('slotDue theo modulo, gồm cả khi vòng qua 0', () => {
    expect(slotDue(5, 5, 1, 200)).toBe(true);
    expect(slotDue(5, 4, 1, 200)).toBe(false);
    expect(slotDue(5, 3, 3, 200)).toBe(true);
    expect(slotDue(5, 6, 3, 200)).toBe(false);
    expect(slotDue(1, 399, 3, 200)).toBe(true); // tick 399, 400, 401 ≡ slot 199, 0, 1
    expect(slotDue(2, 399, 3, 200)).toBe(false);
    expect(slotDue(7, 0, 200, 200)).toBe(true);
  });
});

describe('AutosavePhase (bước 5, D-02, A-295)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('slot đến hạn: lưu và xoá dirty; entity sạch hoặc chưa tới slot thì bỏ qua', () => {
    const h = harness();
    const due = h.add(entity(1, 10));
    const clean = h.add(entity(2, 10));
    const later = h.add(entity(3, 11));
    due.dirty = true;
    later.dirty = true;
    h.phase.run(ctx(210));
    expect(savedIds(h)).toEqual(['c1']);
    expect(h.enqueued[0]).toMatchObject({ characterId: 'c1', mapId: 'dawn_village', posX: 401 });
    expect([due.dirty, clean.dirty, later.dirty]).toEqual([false, false, true]);
  });

  it('LOADING và LINKDEAD bẩn cũng được lưu', () => {
    const h = harness();
    const loading = h.add(entity(1, 0, 'LOADING'));
    const linkdead = h.add(entity(2, 0, 'LINKDEAD'));
    loading.dirty = true;
    linkdead.dirty = true;
    h.phase.run(ctx(400));
    expect(savedIds(h).sort()).toEqual(['c1', 'c2']);
  });

  it('lần chạy đầu chỉ xét đúng slot của tick đó (span 1)', () => {
    const h = harness();
    for (let s = 0; s < 200; s += 1) h.add(entity(s + 1, s)).dirty = true;
    h.phase.run(ctx(1_005));
    expect(savedIds(h)).toEqual(['c6']);
  });

  it('nhảy k+1 tick (scheduler bỏ k tick): lưu mọi slot ở giữa; trần SAVE_SLOTS', () => {
    const h = harness();
    for (let s = 0; s < 200; s += 1) h.add(entity(s + 1, s));
    h.phase.run(ctx(10));
    for (const e of h.directory.all()) e.dirty = true;
    h.phase.run(ctx(14)); // bỏ 11, 12, 13
    expect(savedIds(h)).toEqual(['c12', 'c13', 'c14', 'c15']);
    h.enqueued.length = 0;
    for (const e of h.directory.all()) e.dirty = true;
    h.phase.run(ctx(14 + 5_000)); // treo rất lâu: mọi slot đúng một lần
    expect(h.enqueued).toHaveLength(200);
    expect(new Set(savedIds(h)).size).toBe(200);
  });

  it('400 entity, SAVE_SLOTS = 200: mỗi entity được lưu đúng một lần trong mỗi 200 tick liên tiếp', () => {
    const h = harness();
    const all: PlayerEntity[] = [];
    for (let i = 0; i < 400; i += 1) all.push(h.add(entity(i + 1, (i * 7) % 200)));
    for (let tick = 1_000; tick < 1_600; tick += 1) {
      for (const e of all) e.dirty = true;
      if (tick === 1_000 || tick === 1_200 || tick === 1_400) h.enqueued.length = 0;
      h.phase.run(ctx(tick));
      if (tick === 1_199 || tick === 1_399 || tick === 1_599) {
        const counts = new Map<string, number>();
        for (const id of savedIds(h)) counts.set(id, (counts.get(id) ?? 0) + 1);
        expect(counts.size).toBe(400);
        expect([...counts.values()].every((n) => n === 1)).toBe(true);
      }
    }
  });

  it('run() đồng bộ, không await: trả về trước khi lệnh ghi DB nào bắt đầu (NT1-31, cấu trúc)', async () => {
    expect(AutosavePhase.prototype.run.constructor.name).toBe('Function');
    let inTick = false;
    const startedInTick: boolean[] = [];
    let settled = 0;
    const writer = {
      saveRuntimeState: vi.fn(async (): Promise<'saved'> => {
        startedInTick.push(inTick);
        await Promise.resolve();
        settled += 1;
        return 'saved';
      }),
    };
    const persistence = new PersistenceService(writer as unknown as CharacterPersistenceService);
    const directory = new PlayerDirectory();
    const phase = new AutosavePhase(directory, persistence, loadConfig({ NODE_ENV: 'test' }));
    for (let i = 0; i < 3; i += 1) {
      const e = entity(i + 1, 7);
      e.dirty = true;
      directory.add(e);
    }
    inTick = true;
    const result: unknown = phase.run(ctx(207));
    inTick = false;
    expect(result).toBeUndefined();
    expect(writer.saveRuntimeState).not.toHaveBeenCalled();
    expect(settled).toBe(0);
    expect(persistence.pendingCount).toBe(3);
    await vi.waitFor(() => expect(settled).toBe(3));
    expect(startedInTick).toEqual([false, false, false]);
  });
});

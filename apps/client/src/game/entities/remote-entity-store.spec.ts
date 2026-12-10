// Kho thực thể khác (C5.3, C3.2): spawn/thay/despawn/update, eid vắng trong snapshot giữ nguyên, vòng 20 mẫu, clear,
// tick snapshot mới nhất, mẫu ngầm khi có lại sau quãng vắng (A-305), thứ tự gọi listener, tái sử dụng mẫu.
import type { EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { REMOTE_SAMPLE_CAPACITY, RemoteEntityStore, type RemoteEntityListener } from './remote-entity-store';

function recorder(): { log: string[]; listener: RemoteEntityListener } {
  const log: string[] = [];
  return {
    log,
    listener: {
      onSpawned: (e) => log.push(`spawn:${e.eid}:${e.name}`),
      onDespawned: (eid) => log.push(`despawn:${eid}`),
      onUpdated: (e) => log.push(`update:${e.eid}:${e.name}:${e.level}`),
      onCleared: () => log.push('clear'),
    },
  };
}

const spawnOf = (eid: number, over: Partial<EntitySpawn> = {}): EntitySpawn => ({
  eid,
  kind: 'player',
  name: `P${eid}`,
  race: 'HUMAN',
  level: 1,
  appearance: { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 },
  x: 100 + eid,
  y: 500,
  anim: 0,
  flags: 2,
  ...over,
});

describe('RemoteEntityStore', () => {
  it('spawn: mẫu đầu ở tick của gói; spawn lại cùng eid thì thay thông tin và mẫu', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 10, entities: [spawnOf(1), spawnOf(2)] });
    expect(store.size).toBe(2);
    expect(store.latest(1)).toEqual({ tick: 10, x: 101, y: 500, anim: 0, flags: 2 });
    store.applySnapshot(11, [[1, 150, 480, 3, 0]]);
    store.spawn({ tick: 20, entities: [spawnOf(1, { name: 'Moi', level: 5, x: 900 })] });
    expect(store.size).toBe(2);
    expect(store.get(1)?.name).toBe('Moi');
    expect(store.get(1)?.level).toBe(5);
    expect(store.get(1)?.samples).toEqual([{ tick: 20, x: 900, y: 500, anim: 0, flags: 2 }]);
  });

  it('despawn gỡ ngay; eid lạ không lỗi', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 1, entities: [spawnOf(1), spawnOf(2), spawnOf(3)] });
    store.despawn([2, 99]);
    const eids: number[] = [];
    store.forEach((e) => eids.push(e.eid));
    expect(eids).toEqual([1, 3]);
    expect(store.latest(2)).toBeUndefined();
  });

  it('update đổi cấp và tên khi có trường; eid lạ bỏ qua', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 1, entities: [spawnOf(7)] });
    store.update({ eid: 7, level: 12 });
    expect(store.get(7)?.level).toBe(12);
    expect(store.get(7)?.name).toBe('P7');
    store.update({ eid: 7, name: 'Doi' });
    expect(store.get(7)?.name).toBe('Doi');
    expect(() => store.update({ eid: 8, level: 3 })).not.toThrow();
  });

  it('snapshot: eid có mặt thêm mẫu, eid vắng giữ nguyên, eid chưa spawn bỏ qua, tick cũ bỏ qua', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 5, entities: [spawnOf(1), spawnOf(2)] });
    store.applySnapshot(6, [
      [1, 120, 490, 2, 1],
      [42, 0, 0, 0, 0],
    ]);
    expect(store.latest(1)).toEqual({ tick: 6, x: 120, y: 490, anim: 2, flags: 1 });
    expect(store.latest(2)).toEqual({ tick: 5, x: 102, y: 500, anim: 0, flags: 2 });
    expect(store.get(42)).toBeUndefined();
    store.applySnapshot(4, [[1, 0, 0, 0, 0]]);
    expect(store.latest(1)?.tick).toBe(6);
    store.applySnapshot(6, [[1, 125, 491, 2, 1]]); // cùng tick: thay mẫu cuối
    expect(store.get(1)?.samples).toHaveLength(2);
    expect(store.latest(1)?.x).toBe(125);
  });

  it(`giữ tối đa ${REMOTE_SAMPLE_CAPACITY} mẫu gần nhất, cũ → mới`, () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 0, entities: [spawnOf(1)] });
    for (let t = 1; t <= 50; t++) store.applySnapshot(t, [[1, t, 0, 0, 0]]);
    const samples = store.get(1)?.samples ?? [];
    expect(samples).toHaveLength(REMOTE_SAMPLE_CAPACITY);
    expect(samples[0]?.tick).toBe(31);
    expect(samples[samples.length - 1]?.tick).toBe(50);
  });

  it('clear bỏ hết; mẫu được tái sử dụng sau đó mà không lẫn dữ liệu cũ', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 1, entities: [spawnOf(1), spawnOf(2)] });
    for (let t = 2; t < 10; t++) store.applySnapshot(t, [[1, t, t, 1, 0]]);
    store.clear();
    expect(store.size).toBe(0);
    store.spawn({ tick: 100, entities: [spawnOf(3)] });
    expect(store.get(3)?.samples).toEqual([{ tick: 100, x: 103, y: 500, anim: 0, flags: 2 }]);
  });

  it('latestSnapshotTick: tăng theo snapshot mới hơn, không lùi, về 0 sau clear', () => {
    const store = new RemoteEntityStore();
    expect(store.latestSnapshotTick).toBe(0);
    store.applySnapshot(7, []);
    store.applySnapshot(5, []);
    expect(store.latestSnapshotTick).toBe(7);
    store.applySnapshot(8, []);
    expect(store.latestSnapshotTick).toBe(8);
    store.clear();
    expect(store.latestSnapshotTick).toBe(0);
  });

  it('mẫu ngầm (A-305): có lại sau quãng vắng → chèn bản sao mẫu cuối tại tick snapshot liền trước', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 10, entities: [spawnOf(1, { x: 100 }), spawnOf(2, { x: 500 })] });
    store.applySnapshot(10, [[1, 100, 500, 0, 2]]);
    for (let t = 11; t <= 14; t++) store.applySnapshot(t, [[2, 500 + t, 500, 2, 2]]); // eid 1 vắng (đứng yên)
    store.applySnapshot(15, [[1, 111, 500, 2, 2]]); // eid 1 bắt đầu chạy ở tick 15
    expect(store.get(1)?.samples.map((s) => [s.tick, s.x])).toEqual([
      [10, 100],
      [14, 100],
      [15, 111],
    ]);
    // Có mặt liên tục: không chèn gì.
    expect(store.get(2)?.samples.map((s) => s.tick)).toEqual([10, 11, 12, 13, 14]);
  });

  it('mẫu ngầm: không chèn khi snapshot liền trước có entity, khi vừa clear (tick trước = 0), hay khi chỉ là spawn', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 3, entities: [spawnOf(1)] });
    store.applySnapshot(4, [[1, 120, 500, 2, 2]]); // tick trước = 0 → không chèn
    expect(store.get(1)?.samples.map((s) => s.tick)).toEqual([3, 4]);
    store.applySnapshot(5, [[1, 130, 500, 2, 2]]); // mẫu cuối (4) = tick trước → không chèn
    expect(store.get(1)?.samples.map((s) => s.tick)).toEqual([3, 4, 5]);
    store.spawn({ tick: 9, entities: [spawnOf(2)] }); // spawn mới ở tick 9 > tick trước 5
    store.applySnapshot(10, [[2, 300, 500, 2, 2]]); // mẫu cuối (9) không cũ hơn tick trước (5)
    expect(store.get(2)?.samples.map((s) => s.tick)).toEqual([9, 10]);
  });

  it('listener: spawn mới, thay cùng eid (despawn trước rồi spawn), update có trường, despawn, clear', () => {
    const { log, listener } = recorder();
    const store = new RemoteEntityStore(listener);
    store.spawn({ tick: 1, entities: [spawnOf(1), spawnOf(2)] });
    store.spawn({ tick: 2, entities: [spawnOf(1, { name: 'Moi' })] });
    store.update({ eid: 2, level: 9 });
    store.update({ eid: 2 }); // không có trường đổi → không báo
    store.update({ eid: 42, level: 3 }); // eid lạ → không báo
    store.despawn([2, 77]);
    store.clear();
    expect(log).toEqual([
      'spawn:1:P1',
      'spawn:2:P2',
      'despawn:1',
      'spawn:1:Moi',
      'update:2:P2:9',
      'despawn:2',
      'clear',
    ]);
  });

  it('mẫu lấy lại từ pool sau despawn: không cấp phát object mẫu mới', () => {
    const store = new RemoteEntityStore();
    store.spawn({ tick: 1, entities: [spawnOf(1)] });
    for (let t = 2; t <= 6; t++) store.applySnapshot(t, [[1, t, 0, 0, 0]]);
    const used = new Set(store.get(1)?.samples);
    store.despawn([1]);
    store.spawn({ tick: 7, entities: [spawnOf(2)] });
    for (let t = 8; t <= 11; t++) store.applySnapshot(t, [[2, t, 0, 0, 0]]);
    const again = store.get(2)?.samples ?? [];
    expect(again).toHaveLength(5);
    for (const s of again) expect(used.has(s)).toBe(true);
  });
});

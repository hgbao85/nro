// Kho thực thể khác (C5.3): spawn/thay/despawn/update, eid vắng trong snapshot giữ nguyên, vòng 20 mẫu, clear.
import type { EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { REMOTE_SAMPLE_CAPACITY, RemoteEntityStore } from './remote-entity-store';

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
});

// RemotePresenter (C3.6, A-306): chỉ entity đã có texture vào `others`; mini-map có cả entity chờ texture; LINKDEAD
// vẽ mờ; mảng kết quả và object dùng lại; despawn/clear dọn roster + nội suy.
import { AnimId, EntityFlags, type Appearance, type EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterTextureKey, type CharacterTextureKey } from '../assets/texture-keys';
import type { Vec2 } from '../bridge/game-events';
import { LINKDEAD_ALPHA } from '../game-constants';
import { RemotePresenter } from './remote-presenter';
import type { RosterTextures } from './remote-roster';

class Textures implements RosterTextures {
  readonly cached = new Set<string>();
  refs = 0;
  has = (key: CharacterTextureKey): boolean => this.cached.has(key);
  acquire(race: EntitySpawn['race'], appearance: Appearance): CharacterTextureKey {
    const key = characterTextureKey(race, appearance);
    this.cached.add(key);
    this.refs += 1;
    return key;
  }
  release(): void {
    this.refs -= 1;
  }
}

const G = EntityFlags.GROUNDED;
const spawnOf = (eid: number, hairStyle: number, flags: number = G): EntitySpawn => ({
  eid,
  kind: 'player',
  name: `P${eid}`,
  race: 'HUMAN',
  level: 4,
  appearance: { gender: 'MALE', hairStyle, hairColor: 1, outfitColor: 2 },
  x: 100 * eid,
  y: 500,
  anim: AnimId.IDLE,
  flags,
});

function setup() {
  const textures = new Textures();
  // Đồng hồ giả (D-54: `renderTick` một tham số): một tick trước snapshot mới nhất của chính kho.
  let store: { readonly latestSnapshotTick: number } | null = null;
  const presenter = new RemotePresenter({
    clock: { renderTick: () => (store?.latestSnapshotTick ?? 0) - 1, renderJumps: () => 0 },
    textures,
    text: { nameplate: (n, l) => `${n} · Cấp ${l}` },
  });
  store = presenter.store;
  return { textures, presenter };
}

describe('RemotePresenter', () => {
  it('others chỉ gồm entity đã có texture; mini-map gồm mọi entity theo vị trí đã nội suy', () => {
    const { presenter } = setup();
    presenter.store.spawn({ tick: 1, entities: [spawnOf(1, 0), spawnOf(2, 1), spawnOf(3, 2)] });
    const others = presenter.update(0);
    expect(others.map((o) => o.eid)).toEqual([1, 2]); // ngân sách 2 texture mới/frame
    expect(others[0]).toMatchObject({ label: 'P1 · Cấp 4', x: 100, y: 500, alpha: 1, facingLeft: false });
    const points: Vec2[] = [{ x: -1, y: -1 }];
    const keep = points[0];
    presenter.minimapPoints(points);
    expect(points).toEqual([
      { x: 100, y: 500 },
      { x: 200, y: 500 },
      { x: 300, y: 500 },
    ]);
    expect(points[0]).toBe(keep); // object có sẵn được dùng lại
    expect(presenter.update(16).map((o) => o.eid)).toEqual([1, 2, 3]);
  });

  it('entity LINKDEAD vẽ mờ (alpha 0,5), hết LINKDEAD thì alpha 1', () => {
    const { presenter } = setup();
    presenter.store.spawn({ tick: 1, entities: [spawnOf(1, 0, G | EntityFlags.LINKDEAD)] });
    expect(presenter.update(0)[0]?.alpha).toBe(LINKDEAD_ALPHA);
    presenter.store.applySnapshot(2, [[1, 100, 500, AnimId.IDLE, G]]);
    presenter.store.applySnapshot(3, [[1, 100, 500, AnimId.IDLE, G]]);
    expect(presenter.update(16)[0]?.alpha).toBe(1);
  });

  it('mảng và object OtherFrame dùng lại giữa các frame', () => {
    const { presenter } = setup();
    presenter.store.spawn({ tick: 1, entities: [spawnOf(1, 0)] });
    const a = presenter.update(0);
    const first = a[0];
    const b = presenter.update(16);
    expect(b).toBe(a);
    expect(b[0]).toBe(first);
  });

  it('despawn, clear, dispose: gỡ khỏi others và mini-map, thả mọi texture', () => {
    const { textures, presenter } = setup();
    presenter.store.spawn({ tick: 1, entities: [spawnOf(1, 0), spawnOf(2, 1)] });
    presenter.update(0);
    presenter.store.despawn([1]);
    expect(presenter.update(16).map((o) => o.eid)).toEqual([2]);
    presenter.store.clear();
    expect(presenter.update(32)).toHaveLength(0);
    const points: Vec2[] = [{ x: 0, y: 0 }];
    presenter.minimapPoints(points);
    expect(points).toHaveLength(0);
    expect(textures.refs).toBe(0);
    presenter.store.spawn({ tick: 5, entities: [spawnOf(3, 2)] });
    presenter.update(48);
    presenter.dispose();
    expect(textures.refs).toBe(0);
  });
});

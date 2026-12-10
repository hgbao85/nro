// RemoteRoster (C3.5, A-306): tối đa 2 texture mới mỗi frame, key đã có lấy ngay, acquire/release cân bằng qua spawn,
// despawn, thay thế, clear, dispose; nhãn theo GameText và đổi khi entity:update.
import type { Appearance, EntitySpawn } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { characterTextureKey, type CharacterTextureKey } from '../assets/texture-keys';
import { RemoteEntityStore } from '../entities/remote-entity-store';
import { CHARACTER_TEXTURE_BUILDS_PER_FRAME } from '../game-constants';
import { RemoteRoster, type RosterTextures } from './remote-roster';

class FakeTextures implements RosterTextures {
  readonly built: string[] = [];
  readonly refs = new Map<string, number>();
  readonly cached = new Set<string>();
  acquires = 0;
  releases = 0;
  has(key: CharacterTextureKey): boolean {
    return this.cached.has(key);
  }
  acquire(race: EntitySpawn['race'], appearance: Appearance): CharacterTextureKey {
    const key = characterTextureKey(race, appearance);
    if (!this.cached.has(key)) {
      this.cached.add(key);
      this.built.push(key);
    }
    this.refs.set(key, (this.refs.get(key) ?? 0) + 1);
    this.acquires += 1;
    return key;
  }
  release(key: CharacterTextureKey): void {
    const n = this.refs.get(key) ?? 0;
    if (n <= 0) throw new Error(`release thừa: ${key}`);
    this.refs.set(key, n - 1);
    this.releases += 1;
  }
  outstanding(): number {
    let sum = 0;
    for (const n of this.refs.values()) sum += n;
    return sum;
  }
}

const spawnOf = (eid: number, hairStyle: number, over: Partial<EntitySpawn> = {}): EntitySpawn => ({
  eid,
  kind: 'player',
  name: `P${eid}`,
  race: 'SPIRIT',
  level: 2,
  appearance: { gender: 'FEMALE', hairStyle, hairColor: 0, outfitColor: 0 },
  x: 0,
  y: 0,
  anim: 0,
  flags: 2,
  ...over,
});

function setup() {
  const textures = new FakeTextures();
  const roster = new RemoteRoster({ textures, text: { nameplate: (n, l) => `${n} · Cấp ${l}` } });
  const store = new RemoteEntityStore(roster);
  return { textures, roster, store };
}

describe('RemoteRoster', () => {
  it(`sinh tối đa ${CHARACTER_TEXTURE_BUILDS_PER_FRAME} texture mới mỗi frame, theo thứ tự spawn`, () => {
    const { textures, roster, store } = setup();
    store.spawn({ tick: 1, entities: [spawnOf(1, 0), spawnOf(2, 1), spawnOf(3, 2), spawnOf(4, 3)] });
    expect(roster.pendingCount).toBe(4);
    expect(roster.get(1)).toMatchObject({ displayLabel: 'P1 · Cấp 2', textureKey: null });
    roster.pump();
    expect(textures.built).toHaveLength(2);
    expect(roster.get(1)?.textureKey).not.toBeNull();
    expect(roster.get(2)?.textureKey).not.toBeNull();
    expect(roster.get(3)?.textureKey).toBeNull();
    expect(roster.pendingCount).toBe(2);
    roster.pump();
    expect(textures.built).toHaveLength(4);
    expect(roster.pendingCount).toBe(0);
  });

  it('key đã có trong cache (hoặc vừa sinh trong frame) được lấy ngay, không tốn ngân sách', () => {
    const { textures, roster, store } = setup();
    textures.cached.add(characterTextureKey('SPIRIT', spawnOf(9, 3).appearance));
    const entities = [spawnOf(1, 0), spawnOf(2, 1), spawnOf(3, 0), spawnOf(4, 3), spawnOf(5, 2)];
    store.spawn({ tick: 1, entities });
    roster.pump();
    // 1 (mới), 2 (mới), 3 (cùng key với 1), 4 (đã có) lấy ngay; 5 (mới, hết ngân sách) chờ.
    expect([1, 2, 3, 4, 5].map((eid) => roster.get(eid)?.textureKey !== null)).toEqual([true, true, true, true, false]);
    expect(textures.built).toHaveLength(2);
  });

  it('acquire/release cân bằng qua despawn, thay thế, clear, dispose (mỗi key release đúng một lần)', () => {
    const { textures, roster, store } = setup();
    store.spawn({ tick: 1, entities: [spawnOf(1, 0), spawnOf(2, 1), spawnOf(3, 2)] });
    roster.pump();
    store.despawn([1]); // đã có texture → release
    store.despawn([3]); // còn chờ texture → không release gì
    expect(textures.releases).toBe(1);
    store.spawn({ tick: 2, entities: [spawnOf(2, 3)] }); // thay cùng eid → release key cũ
    expect(textures.releases).toBe(2);
    roster.pump();
    store.spawn({ tick: 3, entities: [spawnOf(5, 0), spawnOf(6, 1)] });
    roster.pump();
    store.clear();
    expect(textures.outstanding()).toBe(0);
    expect(roster.size).toBe(0);
    store.spawn({ tick: 4, entities: [spawnOf(7, 2)] });
    roster.pump();
    roster.dispose();
    roster.dispose();
    expect(textures.outstanding()).toBe(0);
    expect(textures.acquires).toBe(textures.releases);
  });

  it('entity:update đổi nhãn theo GameText; eid lạ bỏ qua', () => {
    const { roster, store } = setup();
    store.spawn({ tick: 1, entities: [spawnOf(1, 0)] });
    store.update({ eid: 1, level: 7, name: 'Moi' });
    expect(roster.get(1)?.displayLabel).toBe('Moi · Cấp 7');
    expect(() => roster.onUpdated({ ...spawnOf(9, 0), samples: [] })).not.toThrow();
  });
});

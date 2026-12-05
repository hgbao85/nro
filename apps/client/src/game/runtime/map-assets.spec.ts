// Tài nguyên theo map (NT1-20, TC-P1-WLD-10): 10 vòng qua lại và A → B → A trước khi hiện giữ nguyên số texture
// trong bộ nhớ; key dùng chung (decor_tree, fx_portal) không bao giờ bị gỡ khi một trong hai map đang hiện.
import type { MapId } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MapTextureLoader } from '../assets/map-texture-loader';
import type { GeneratedTexture } from '../assets/procedural';
import type { TextureSink } from '../assets/texture-sink';
import type { BgmKey } from '../assets/procedural/audio';
import { MapAssets, tilemapCacheKey } from './map-assets';
import type { LoadedMapView } from './map-data-loader';

class MemorySink implements TextureSink {
  readonly keys = new Set<string>();
  readonly removed: string[] = [];
  adds = 0;
  has(key: string): boolean {
    return this.keys.has(key);
  }
  add(key: string): void {
    this.adds += 1;
    this.keys.add(key);
  }
  remove(key: string): void {
    this.removed.push(key);
    this.keys.delete(key);
  }
}

const TINY: GeneratedTexture = {
  image: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
  frames: [],
  anims: [],
};
const MUSIC: Record<MapId, BgmKey> = { dawn_village: 'bgm_village', windy_meadow: 'bgm_meadow' };
const mapOf = (mapId: MapId): LoadedMapView =>
  ({
    mapId,
    version: 1,
    tiled: { id: mapId },
    parsed: { properties: { music: MUSIC[mapId] } },
  }) as unknown as LoadedMapView;

function setup() {
  const sink = new MemorySink();
  const textures = new MapTextureLoader(sink, () => TINY);
  const tilemaps = new Map<string, unknown>();
  const musicReleased: BgmKey[] = [];
  const data = new Map<MapId, number>();
  const assets = new MapAssets(
    textures,
    { add: (k, d) => tilemaps.set(k, d), remove: (k) => tilemaps.delete(k) },
    { release: (k) => musicReleased.push(k) },
    {
      retain: (m) => data.set(m.mapId, (data.get(m.mapId) ?? 0) + 1),
      release: (id) => data.set(id, (data.get(id) ?? 0) - 1),
    },
  );
  /** Một lần đổi map đúng thứ tự của MapTransition: giữ map mới, xếp hàng thả map cũ, rồi (sau khi hiện) thả. */
  const travel = (from: MapId | null, to: MapId, reveal = true): void => {
    assets.acquire(mapOf(to));
    if (from !== null) assets.scheduleRelease(from);
    if (reveal) assets.flushReleases();
  };
  return { sink, textures, tilemaps, musicReleased, data, assets, travel };
}

describe('MapAssets', () => {
  it('10 vòng qua lại: số texture sau mỗi lần tới một map bằng lần tới đầu tiên; texture chỉ sinh khi đếm 0 → 1', () => {
    const s = setup();
    s.travel(null, 'dawn_village');
    const atDawn = s.sink.keys.size;
    s.travel('dawn_village', 'windy_meadow');
    const atWindy = s.sink.keys.size;
    for (let i = 0; i < 10; i++) {
      s.travel('windy_meadow', 'dawn_village');
      expect(s.sink.keys.size).toBe(atDawn);
      expect(s.assets.refCount('dawn_village')).toBe(1);
      expect(s.assets.refCount('windy_meadow')).toBe(0);
      s.travel('dawn_village', 'windy_meadow');
      expect(s.sink.keys.size).toBe(atWindy);
    }
    expect([...s.sink.keys].sort()).toEqual(
      ['bg_meadow_far', 'bg_meadow_near', 'decor_rock', 'decor_tree', 'fx_portal', 'tiles_meadow'].sort(),
    );
    // Chỉ sinh key riêng của map vừa tới: dawn 7 key lần đầu, mỗi lần sang windy 4 key, mỗi lần về dawn 5 key.
    expect(s.sink.adds).toBe(7 + 11 * 4 + 10 * 5);
    expect(s.tilemaps.size).toBe(1);
    expect(s.data.get('dawn_village')).toBe(0);
    expect(s.data.get('windy_meadow')).toBe(1);
  });

  it('key dùng chung không bao giờ bị gỡ khi đang ở một trong hai map', () => {
    const s = setup();
    s.travel(null, 'dawn_village');
    for (let i = 0; i < 10; i++) {
      s.travel('dawn_village', 'windy_meadow');
      s.travel('windy_meadow', 'dawn_village');
    }
    expect(s.sink.removed).not.toContain('decor_tree');
    expect(s.sink.removed).not.toContain('fx_portal');
    expect(s.textures.refCount('decor_tree')).toBe(1);
    expect(s.textures.refCount('fx_portal')).toBe(1);
  });

  it('thả không bao giờ làm ngay: chỉ khi flushReleases', () => {
    const s = setup();
    s.travel(null, 'dawn_village');
    s.travel('dawn_village', 'windy_meadow', false);
    expect(s.sink.has('decor_house')).toBe(true);
    expect(s.tilemaps.has(tilemapCacheKey('dawn_village'))).toBe(true);
    expect(s.assets.pendingReleases).toEqual(['dawn_village']);
    s.assets.flushReleases();
    expect(s.sink.has('decor_house')).toBe(false);
    expect(s.tilemaps.has(tilemapCacheKey('dawn_village'))).toBe(false);
    expect(s.musicReleased).toEqual(['bgm_village']);
  });

  it('A → B → A trước khi hiện: A giữ 2 → 1, B 1 → 0, số texture như lúc ở A', () => {
    const s = setup();
    s.travel(null, 'dawn_village');
    const atDawn = new Set(s.sink.keys);
    s.travel('dawn_village', 'windy_meadow', false);
    s.travel('windy_meadow', 'dawn_village', false);
    expect(s.assets.refCount('dawn_village')).toBe(2);
    expect(s.assets.refCount('windy_meadow')).toBe(1);
    s.assets.flushReleases();
    expect(s.assets.refCount('dawn_village')).toBe(1);
    expect(s.assets.refCount('windy_meadow')).toBe(0);
    expect(s.sink.keys).toEqual(atDawn);
    expect(s.sink.removed).not.toContain('decor_tree');
    expect(s.musicReleased).toEqual(['bgm_meadow']);
    expect(s.tilemaps.has(tilemapCacheKey('dawn_village'))).toBe(true);
    expect(s.data.get('dawn_village')).toBe(1);
  });
});

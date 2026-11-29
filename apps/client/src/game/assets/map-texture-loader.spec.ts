// Vòng đời texture theo map (ARCHITECTURE.md mục 6.5): chỉ sinh phần còn thiếu, giữ texture dùng chung, đi qua lại
// không làm số texture tăng.
import type { MapId } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MapTextureLoader } from './map-texture-loader';
import { createImage, type GeneratedTexture } from './procedural';
import type { MapTextureKey } from './texture-keys';
import type { TextureSink } from './texture-sink';

class MemorySink implements TextureSink {
  readonly textures = new Map<string, GeneratedTexture>();
  adds = 0;
  has(key: string): boolean {
    return this.textures.has(key);
  }
  add(key: string, texture: GeneratedTexture): void {
    this.adds += 1;
    this.textures.set(key, texture);
  }
  remove(key: string): void {
    this.textures.delete(key);
  }
}

function setup() {
  const sink = new MemorySink();
  const generated: MapTextureKey[] = [];
  const loader = new MapTextureLoader(sink, (key) => {
    generated.push(key);
    return { image: createImage(1, 1), frames: [], anims: [] };
  });
  return { sink, generated, loader };
}

describe('MapTextureLoader', () => {
  it('vào map sinh đủ texture của map; vào map kế chỉ sinh phần còn thiếu', () => {
    const { sink, loader } = setup();
    expect(loader.acquire('dawn_village')).toHaveLength(7);
    expect(loader.acquire('windy_meadow').sort()).toEqual(
      ['bg_meadow_far', 'bg_meadow_near', 'decor_rock', 'tiles_meadow'].sort(),
    );
    expect(loader.refCount('decor_tree')).toBe(2);
    expect(loader.release('dawn_village').sort()).toEqual(
      ['bg_village_far', 'bg_village_near', 'decor_house', 'decor_sign', 'tiles_village'].sort(),
    );
    expect(sink.has('decor_tree')).toBe(true);
    expect(sink.has('fx_portal')).toBe(true);
    expect(sink.has('tiles_village')).toBe(false);
    expect(sink.textures.size).toBe(6);
  });

  it('qua lại 10 vòng: số texture không tăng, texture dùng chung chỉ sinh một lần', () => {
    const { sink, generated, loader } = setup();
    loader.acquire('dawn_village');
    let current: MapId = 'dawn_village';
    for (let i = 0; i < 20; i++) {
      const next: MapId = current === 'dawn_village' ? 'windy_meadow' : 'dawn_village';
      loader.acquire(next);
      loader.release(current);
      current = next;
      expect(sink.textures.size).toBeLessThanOrEqual(7);
    }
    expect(generated.filter((k) => k === 'decor_tree')).toHaveLength(1);
    expect(generated.filter((k) => k === 'fx_portal')).toHaveLength(1);
    expect(sink.textures.size).toBe(7); // đang ở dawn_village
  });

  it('thả map chưa giữ là no-op', () => {
    const { sink, loader } = setup();
    expect(loader.release('windy_meadow')).toEqual([]);
    expect(sink.textures.size).toBe(0);
  });
});

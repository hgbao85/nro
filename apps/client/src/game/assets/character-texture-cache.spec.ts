// Texture nhân vật sinh lười (D-40): chỉ sinh khi có entity/preview cần, key có hậu tố _g0/_g1, giải phóng sau 30 s.
import type { Appearance } from '@dw/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHARACTER_TEXTURE_RELEASE_MS, CharacterTextureCache, type ScheduleRelease } from './character-texture-cache';
import { CharacterSheetFactory, type GeneratedTexture } from './procedural';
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

interface Timer {
  fn: () => void;
  ms: number;
  cancelled: boolean;
}

function manualSchedule(): { schedule: ScheduleRelease; timers: Timer[] } {
  const timers: Timer[] = [];
  const schedule: ScheduleRelease = (fn, ms) => {
    const t: Timer = { fn, ms, cancelled: false };
    timers.push(t);
    return () => {
      t.cancelled = true;
    };
  };
  return { schedule, timers };
}

const fire = (timers: Timer[]): void => timers.filter((t) => !t.cancelled).forEach((t) => t.fn());

const MALE: Appearance = { gender: 'MALE', hairStyle: 2, hairColor: 0, outfitColor: 1 };
const FEMALE: Appearance = { gender: 'FEMALE', hairStyle: 2, hairColor: 3, outfitColor: 2 };

describe('CharacterTextureCache', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('chưa có entity thì chưa sinh gì; lần đầu cần mới sinh đúng 3 lớp của bộ (tộc, giới tính, kiểu tóc)', () => {
    const factory = new CharacterSheetFactory();
    const sink = new MemorySink();
    const cache = new CharacterTextureCache(sink, factory, manualSchedule().schedule);
    expect(factory.generatedLayerKeys()).toEqual([]);
    expect(sink.textures.size).toBe(0);

    const key = cache.acquire('HUMAN', MALE);
    expect(key).toBe('char_human_h2_c0_o1_g0');
    expect(factory.generatedLayerKeys()).toEqual([
      'char_human_hair_2_back_g0',
      'char_human_body_g0',
      'char_human_hair_2_front_g0',
    ]);
    cache.acquire('HUMAN', { ...MALE, hairColor: 3, outfitColor: 0 }); // khác màu: dùng lại lớp
    expect(factory.generatedLayerKeys()).toHaveLength(3);
    expect(cache.acquire('HUMAN', FEMALE)).toBe('char_human_h2_c3_o2_g1');
    expect(factory.generatedLayerKeys().slice(3)).toEqual([
      'char_human_hair_2_back_g1',
      'char_human_body_g1',
      'char_human_hair_2_front_g1',
    ]);
  });

  it('nhiều entity cùng ngoại hình dùng chung một texture; frame và animation đúng mục 4.3–4.5', () => {
    const sink = new MemorySink();
    const cache = new CharacterTextureCache(sink, new CharacterSheetFactory(), manualSchedule().schedule);
    const key = cache.acquire('SPIRIT', FEMALE);
    cache.acquire('SPIRIT', FEMALE);
    expect(sink.adds).toBe(1);
    expect(cache.refCount(key)).toBe(2);
    const tex = sink.textures.get(key);
    expect(tex?.frames.map((f) => f.name)).toEqual([
      ...['idle_0', 'idle_1', 'idle_2', 'idle_3'],
      ...['walk_0', 'walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_5'],
      ...['run_0', 'run_1', 'run_2', 'run_3', 'run_4', 'run_5'],
      ...['jump_0', 'jump_1', 'fall_0', 'fall_1'],
    ]);
    expect(tex?.anims.map((a) => [a.key, a.frameRate, a.repeat])).toEqual([
      [`${key}_idle`, 6, -1],
      [`${key}_walk`, 10, -1],
      [`${key}_run`, 14, -1],
      [`${key}_jump`, 10, 0],
      [`${key}_fall`, 8, -1],
    ]);
  });

  it('giải phóng sau 30 s không còn entity dùng; dùng lại trong 30 s thì giữ', () => {
    const sink = new MemorySink();
    const { schedule, timers } = manualSchedule();
    const cache = new CharacterTextureCache(sink, new CharacterSheetFactory(), schedule);
    const key = cache.acquire('BLOOD', MALE);
    cache.acquire('BLOOD', MALE);
    cache.release(key);
    expect(timers).toHaveLength(0);
    cache.release(key);
    expect(timers).toHaveLength(1);
    expect(timers[0]?.ms).toBe(CHARACTER_TEXTURE_RELEASE_MS);
    expect(CHARACTER_TEXTURE_RELEASE_MS).toBe(30_000);

    cache.acquire('BLOOD', MALE); // vào lại AOI trước hạn
    fire(timers);
    expect(sink.has(key)).toBe(true);
    expect(sink.adds).toBe(1);

    cache.release(key);
    fire(timers);
    expect(sink.has(key)).toBe(false);
    expect(cache.size).toBe(0);
    cache.release(key); // thả thừa không lỗi
  });

  it('bộ hẹn giờ mặc định dùng setTimeout 30 s', () => {
    vi.useFakeTimers();
    const sink = new MemorySink();
    const cache = new CharacterTextureCache(sink, new CharacterSheetFactory());
    const key = cache.acquire('HUMAN', MALE);
    cache.release(key);
    vi.advanceTimersByTime(29_999);
    expect(sink.has(key)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(sink.has(key)).toBe(false);
  });

  it('dispose() huỷ mọi hẹn giờ giải phóng còn chờ; release sau đó không hẹn thêm', () => {
    vi.useFakeTimers();
    const sink = new MemorySink();
    const cache = new CharacterTextureCache(sink, new CharacterSheetFactory());
    const male = cache.acquire('HUMAN', MALE);
    const female = cache.acquire('HUMAN', FEMALE);
    cache.release(male);
    expect(vi.getTimerCount()).toBe(1);
    cache.dispose();
    expect(vi.getTimerCount()).toBe(0);
    cache.release(female);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(CHARACTER_TEXTURE_RELEASE_MS * 2);
    expect(sink.has(male)).toBe(true);
    expect(sink.has(female)).toBe(true);
  });

  it('has: chưa sinh → false; đang giữ hoặc chờ gỡ 30 s → true; đã gỡ → false; sink đã có sẵn → true', () => {
    const { schedule, timers } = manualSchedule();
    const sink = new MemorySink();
    const cache = new CharacterTextureCache(sink, new CharacterSheetFactory(), schedule);
    const key = 'char_spirit_h2_c3_o2_g1';
    expect(cache.has(key)).toBe(false);
    expect(cache.acquire('SPIRIT', FEMALE)).toBe(key);
    expect(cache.has(key)).toBe(true);
    cache.release(key);
    expect(cache.has(key)).toBe(true);
    fire(timers);
    expect(cache.has(key)).toBe(false);
    sink.textures.set('char_blood_h0_c0_o0_g0', {
      image: { width: 1, height: 1, data: new Uint8ClampedArray(4) },
      frames: [],
      anims: [],
    });
    expect(cache.has('char_blood_h0_c0_o0_g0')).toBe(true);
  });
});

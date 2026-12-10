// Âm thanh sinh bằng code (D-45, AS-009, AS-010): tất định, độ dài đúng, biên độ trong [-1, 1], hai đầu về 0; sinh
// theo lát (A-257) ra đúng từng mẫu như sinh một lượt và như bộ sinh một lượt trước M4 (mã băm chốt).
import { describe, expect, it } from 'vitest';
import {
  BGM_KEYS,
  bgmKeyForMusic,
  createAudioJob,
  generateAudio,
  PROCEDURAL_AUDIO_SAMPLE_RATE,
  SFX_KEYS,
  type AudioKey,
  type GeneratedAudio,
} from '.';
import { BGM_MEADOW_SPEC } from './bgm-meadow';
import { BGM_VILLAGE_SPEC } from './bgm-village';

const ALL_KEYS: readonly AudioKey[] = [...BGM_KEYS, ...SFX_KEYS];

// Sinh mỗi key một lần cho các kiểm tra đọc (nhạc nền mất vài trăm ms trên máy bận).
const cache = new Map<AudioKey, GeneratedAudio>();
function audioOf(key: AudioKey): GeneratedAudio {
  let a = cache.get(key);
  if (a === undefined) {
    a = generateAudio(key);
    cache.set(key, a);
  }
  return a;
}

function seconds(key: AudioKey): number {
  const a = audioOf(key);
  return a.samples.length / a.sampleRate;
}

/** FNV-1a trên byte của mảng mẫu (so sánh nhanh hơn so từng phần tử). */
function digest(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return `${samples.length}:${(h >>> 0).toString(16)}`;
}

function peak(samples: Float32Array): number {
  let max = 0;
  for (const v of samples) max = Math.max(max, Math.abs(v));
  return max;
}

describe('bộ sinh âm thanh procedural', () => {
  it.each(ALL_KEYS)('%s: cùng key → cùng từng mẫu (tất định), mono 22 050 Hz', (key) => {
    const a = audioOf(key);
    const b = generateAudio(key);
    expect(a.sampleRate).toBe(PROCEDURAL_AUDIO_SAMPLE_RATE);
    expect(digest(b.samples)).toBe(digest(a.samples));
  });

  // Mã băm của bộ sinh một lượt trước khi tách thành việc theo lát (M4, A-257): âm thanh không đổi mẫu nào. Đổi bài
  // hay tiếng có chủ đích thì cập nhật mã băm cùng với AS-009/AS-010.
  it.each([
    ['bgm_village', '661500:c7d753eb'],
    ['bgm_meadow', '481091:42fd9d70'],
    ['sfx_jump', '3969:303708f0'],
    ['sfx_ui_click', '1103:cc5f76c1'],
  ] as const)('%s: đúng từng mẫu như bộ sinh một lượt trước M4', (key, expected) => {
    expect(digest(audioOf(key).samples)).toBe(expected);
  });

  it.each([
    ['bgm_meadow', 4_093],
    ['sfx_jump', 1],
    ['sfx_ui_click', 7],
  ] as const)('%s: sinh theo bước %i đơn vị ra đúng từng mẫu như một lượt', (key, units) => {
    const job = createAudioJob(key);
    expect(() => job.result()).toThrow();
    let steps = 0;
    while (!job.step(units)) steps += 1;
    expect(steps).toBeGreaterThan(1);
    expect(digest(job.result().samples)).toBe(digest(audioOf(key).samples));
  });

  it('các key cho ra âm thanh khác nhau', () => {
    const digests = new Set(ALL_KEYS.map((key) => digest(audioOf(key).samples)));
    expect(digests.size).toBe(ALL_KEYS.length);
  });

  it.each(BGM_KEYS)('%s: vòng lặp 16–32 s, đúng số ô nhịp nguyên, cờ loop', (key) => {
    const s = seconds(key);
    expect(s).toBeGreaterThanOrEqual(16);
    expect(s).toBeLessThanOrEqual(32);
    expect(audioOf(key).loop).toBe(true);
    const spec = key === 'bgm_village' ? BGM_VILLAGE_SPEC : BGM_MEADOW_SPEC;
    expect(s).toBeCloseTo((spec.bars * spec.beatsPerBar * 60) / spec.bpm, 3);
  });

  it.each(SFX_KEYS)('%s: ≤ 0,5 s, phát một lần', (key) => {
    expect(seconds(key)).toBeLessThanOrEqual(0.5);
    expect(seconds(key)).toBeGreaterThan(0.01);
    expect(audioOf(key).loop).toBe(false);
  });

  it.each(ALL_KEYS)('%s: |mẫu| ≤ 1, có tiếng, mẫu đầu và cuối ≈ 0 (không tách ở mép vòng lặp)', (key) => {
    const { samples } = audioOf(key);
    expect(peak(samples)).toBeLessThanOrEqual(1);
    expect(peak(samples)).toBeGreaterThan(0.3);
    expect(samples.every((v) => Number.isFinite(v))).toBe(true);
    expect(Math.abs(samples[0] ?? 1)).toBeLessThan(1e-3);
    expect(Math.abs(samples[samples.length - 1] ?? 1)).toBeLessThan(1e-3);
  });

  it.each(BGM_KEYS)('%s: chỗ nối vòng lặp liền mạch (2 ms đầu và cuối đều nhỏ)', (key) => {
    const { samples, sampleRate } = audioOf(key);
    const n = Math.round(0.002 * sampleRate);
    expect(peak(samples.slice(0, n))).toBeLessThan(0.05);
    expect(peak(samples.slice(samples.length - n))).toBeLessThan(0.05);
  });

  it('nhạc nền theo thuộc tính map `music`; giá trị lạ → null', () => {
    expect(bgmKeyForMusic('bgm_village')).toBe('bgm_village');
    expect(bgmKeyForMusic('bgm_meadow')).toBe('bgm_meadow');
    expect(bgmKeyForMusic('bgm_unknown')).toBeNull();
    expect(bgmKeyForMusic('sfx_jump')).toBeNull();
  });
});

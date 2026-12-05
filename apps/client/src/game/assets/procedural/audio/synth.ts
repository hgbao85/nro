// Bộ tổng hợp thuần TS (không Web Audio, không Math.random): dao động bảng sóng + đường bao, cộng dồn vào Float32Array.
// Cùng tham số và cùng seed → cùng mẫu. Mọi nốt bắt đầu và kết thúc ở biên độ 0 nên không có tiếng "tách".
import type { Rng } from '../prng';

export type Waveform = 'sine' | 'triangle' | 'pulse' | 'noise';

export interface Voice {
  readonly wave: Waveform;
  readonly gain: number;
  readonly attackSec: number;
  readonly releaseSec: number;
  /** Tốc độ tắt dần (1/s) sau đoạn attack; 0 = giữ nguyên. */
  readonly decayPerSec: number;
}

export interface Note {
  readonly startSec: number;
  readonly durationSec: number;
  readonly freq: number;
  /** Tần số cuối nốt (quét tuyến tính); bỏ trống = giữ nguyên. */
  readonly endFreq?: number;
}

const TABLE_BITS = 12;
const TABLE_SIZE = 1 << TABLE_BITS;
const TABLE_MASK = TABLE_SIZE - 1;
let sineTable: Float32Array | null = null;

function table(): Float32Array {
  if (sineTable === null) {
    sineTable = new Float32Array(TABLE_SIZE);
    for (let i = 0; i < TABLE_SIZE; i++) sineTable[i] = Math.sin((2 * Math.PI * i) / TABLE_SIZE);
  }
  return sineTable;
}

type Osc = (t: Float32Array, cycle: number) => number;

/** sin(2π·cycle) tra bảng (chỉ số nguyên, đủ mịn cho 22 050 Hz). */
const oscSine: Osc = (t, cycle) => t[(cycle * TABLE_SIZE) & TABLE_MASK] ?? 0;

const oscTriangle: Osc = (_t, cycle) => 4 * Math.abs(cycle - 0.5) - 1;

/** Sóng vuông mềm: 4 hài bậc lẻ (không răng cưa với nốt ≤ 1,5 kHz ở 22 050 Hz). */
const oscPulse: Osc = (t, cycle) => {
  const p = cycle * TABLE_SIZE;
  return (
    ((t[p & TABLE_MASK] ?? 0) +
      (t[(3 * p) & TABLE_MASK] ?? 0) / 3 +
      (t[(5 * p) & TABLE_MASK] ?? 0) / 5 +
      (t[(7 * p) & TABLE_MASK] ?? 0) / 7) *
    0.9
  );
};

function oscillator(wave: Waveform, rng: Rng | undefined): Osc {
  switch (wave) {
    case 'sine':
      return oscSine;
    case 'triangle':
      return oscTriangle;
    case 'pulse':
      return oscPulse;
    case 'noise':
      return () => (rng === undefined ? 0 : rng() * 2 - 1);
  }
}

export function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function createSamples(seconds: number, sampleRate: number): Float32Array {
  return new Float32Array(Math.max(1, Math.round(seconds * sampleRate)));
}

/** Cộng một nốt vào `out`; phần vượt cuối mảng bị cắt (nốt phải tự kết thúc trước đó để về 0). */
export function renderNote(out: Float32Array, sampleRate: number, voice: Voice, note: Note, rng?: Rng): void {
  const t = table();
  const osc = oscillator(voice.wave, rng);
  const start = Math.round(note.startSec * sampleRate);
  const length = Math.round(note.durationSec * sampleRate);
  const attack = Math.max(1, Math.round(voice.attackSec * sampleRate));
  const release = Math.max(1, Math.round(voice.releaseSec * sampleRate));
  const freqStep = ((note.endFreq ?? note.freq) - note.freq) / Math.max(1, length);
  const decayMul = voice.decayPerSec > 0 ? Math.exp(-voice.decayPerSec / sampleRate) : 1;
  let decay = 1;
  let freq = note.freq;
  let cycle = 0;
  const end = Math.min(length, out.length - start);
  for (let i = Math.max(0, -start); i < end; i++) {
    const rise = i < attack ? i / attack : 1;
    const left = length - 1 - i;
    const fall = left < release ? left / release : 1;
    const idx = start + i;
    out[idx] = (out[idx] ?? 0) + voice.gain * rise * fall * decay * osc(t, cycle);
    decay *= decayMul;
    freq += freqStep;
    cycle += freq / sampleRate;
    if (cycle >= 1) cycle -= Math.floor(cycle);
  }
}

/** Đưa đỉnh |mẫu| về `peak` (≤ 1). */
export function normalizePeak(samples: Float32Array, peak: number): void {
  let max = 0;
  for (const v of samples) max = Math.max(max, Math.abs(v));
  if (max === 0) return;
  const k = peak / max;
  for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] ?? 0) * k;
}

/** Vuốt tuyến tính về 0 ở hai đầu (mép vòng lặp không có tiếng tách). */
export function fadeEdges(samples: Float32Array, sampleRate: number, fadeSec: number): void {
  const n = Math.min(Math.floor(samples.length / 2), Math.max(1, Math.round(fadeSec * sampleRate)));
  const last = samples.length - 1;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    samples[i] = (samples[i] ?? 0) * k;
    samples[last - i] = (samples[last - i] ?? 0) * k;
  }
}

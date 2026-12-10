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

/**
 * Cộng một nốt vào `out` theo từng đoạn (`render(max)`); phần vượt cuối mảng bị cắt (nốt phải tự kết thúc trước đó để
 * về 0). Trạng thái dao động được giữ giữa hai đoạn và phép tính theo đúng thứ tự của một lượt, nên chia bao nhiêu
 * đoạn cũng ra cùng từng mẫu (A-257).
 */
export class NoteCursor {
  private readonly t = table();
  private readonly osc: Osc;
  private readonly gain: number;
  private readonly start: number;
  private readonly length: number;
  private readonly attack: number;
  private readonly release: number;
  private readonly freqStep: number;
  private readonly decayMul: number;
  private readonly end: number;
  private i: number;
  private decay = 1;
  private freq: number;
  private cycle = 0;

  constructor(
    private readonly out: Float32Array,
    private readonly sampleRate: number,
    voice: Voice,
    note: Note,
    rng?: Rng,
  ) {
    this.osc = oscillator(voice.wave, rng);
    this.gain = voice.gain;
    this.start = Math.round(note.startSec * sampleRate);
    this.length = Math.round(note.durationSec * sampleRate);
    this.attack = Math.max(1, Math.round(voice.attackSec * sampleRate));
    this.release = Math.max(1, Math.round(voice.releaseSec * sampleRate));
    this.freqStep = ((note.endFreq ?? note.freq) - note.freq) / Math.max(1, this.length);
    this.decayMul = voice.decayPerSec > 0 ? Math.exp(-voice.decayPerSec / sampleRate) : 1;
    this.freq = note.freq;
    this.end = Math.min(this.length, out.length - this.start);
    this.i = Math.max(0, -this.start);
  }

  get done(): boolean {
    return this.i >= this.end;
  }

  /** Vẽ tiếp tối đa `max` mẫu; trả số mẫu đã vẽ. */
  render(max: number): number {
    const { out, t, osc, gain, start, length, attack, release, freqStep, decayMul, sampleRate } = this;
    const from = this.i;
    const stop = Math.min(this.end, from + max);
    let decay = this.decay;
    let freq = this.freq;
    let cycle = this.cycle;
    let i = from;
    for (; i < stop; i++) {
      const rise = i < attack ? i / attack : 1;
      const left = length - 1 - i;
      const fall = left < release ? left / release : 1;
      const idx = start + i;
      out[idx] = (out[idx] ?? 0) + gain * rise * fall * decay * osc(t, cycle);
      decay *= decayMul;
      freq += freqStep;
      cycle += freq / sampleRate;
      if (cycle >= 1) cycle -= Math.floor(cycle);
    }
    this.i = i;
    this.decay = decay;
    this.freq = freq;
    this.cycle = cycle;
    return i - from;
  }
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

// Soạn một bài nhạc nền lặp vòng bằng PRNG có seed trên một thang âm cố định (giai điệu tự sáng tác, AS-009):
// giai điệu đi từng bậc theo câu 2 ô nhịp, phách mạnh rơi vào nốt của hợp âm, bass theo phách, pad giữ hợp âm.
// Độ dài = số ô nhịp nguyên, mọi nốt kết thúc trước điểm lặp nên hai đầu vòng lặp đều về 0.
import { createRng, hashSeed, type Rng } from '../prng';
import type { AudioPlan, PlannedNote } from './audio-job';
import { PROCEDURAL_AUDIO_SAMPLE_RATE } from './generated-audio';
import { midiToFreq, type Voice } from './synth';

export interface ThemeSpec {
  readonly seed: string;
  readonly bpm: number;
  readonly beatsPerBar: number;
  /** Số ô nhịp của vòng lặp (chẵn). */
  readonly bars: number;
  /** Nốt chủ âm của giai điệu (MIDI). */
  readonly rootMidi: number;
  /** Các bậc của thang âm trong một quãng tám (nửa cung, tăng dần, bắt đầu bằng 0). */
  readonly scale: readonly number[];
  /** Bậc gốc hợp âm của 4 ô nhịp liên tiếp (lặp lại). */
  readonly progression: readonly [number, number, number, number];
  /** Mẫu tiết tấu một ô nhịp, đơn vị phách; số âm = nghỉ. */
  readonly rhythms: readonly (readonly number[])[];
  /** Câu 2 ô nhịp dùng ở mỗi đoạn: câu chẵn (0) ở đoạn chẵn, câu lẻ (1, 2) ở đoạn lẻ. */
  readonly arrangement: readonly number[];
  readonly lead: Voice;
  readonly bass: Voice;
  readonly pad: Voice;
}

interface PhraseNote {
  readonly beat: number; // tính từ đầu câu
  readonly beats: number;
  readonly degree: number;
}

const STEPS: readonly number[] = [-2, -1, -1, 0, 1, 1, 2];
const LOW_DEGREE = 0;
const HIGH_DEGREE = 9;

function degreeToMidi(spec: ThemeSpec, degree: number): number {
  const n = spec.scale.length;
  const octave = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return spec.rootMidi + 12 * octave + (spec.scale[idx] ?? 0);
}

/** Nốt của hợp âm (bậc gốc, +2, +4) gần `degree` nhất. */
function nearestChordTone(spec: ThemeSpec, chordRoot: number, degree: number): number {
  const n = spec.scale.length;
  let best = degree;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let d = LOW_DEGREE; d <= HIGH_DEGREE; d++) {
    const rel = (((d - chordRoot) % n) + n) % n;
    if (rel !== 0 && rel !== 2 && rel !== 4) continue;
    const dist = Math.abs(d - degree);
    if (dist < bestDist) {
      best = d;
      bestDist = dist;
    }
  }
  return best;
}

function pick<T>(rng: Rng, items: readonly T[], fallback: T): T {
  return items[Math.floor(rng() * items.length)] ?? fallback;
}

function composePhrase(spec: ThemeSpec, rng: Rng, chords: readonly [number, number]): PhraseNote[] {
  const notes: PhraseNote[] = [];
  let degree = 4;
  chords.forEach((chordRoot, bar) => {
    const rhythm = pick(rng, spec.rhythms, [spec.beatsPerBar]);
    let beat = 0;
    for (const len of rhythm) {
      const beats = Math.abs(len);
      if (len > 0) {
        degree = Math.min(HIGH_DEGREE, Math.max(LOW_DEGREE, degree + pick(rng, STEPS, 0)));
        if (beat === 0 || beats >= 2) degree = nearestChordTone(spec, chordRoot, degree);
        notes.push({ beat: bar * spec.beatsPerBar + beat, beats, degree });
      }
      beat += beats;
    }
  });
  const last = notes[notes.length - 1];
  if (last !== undefined) notes[notes.length - 1] = { ...last, degree: nearestChordTone(spec, chords[1], 0) };
  return notes;
}

/** Kế hoạch của một bài (thứ tự nốt = thứ tự cộng dồn); mẫu được sinh bằng `createPlanJob` (audio-job.ts). */
export function planTheme(spec: ThemeSpec): AudioPlan {
  const beatSec = 60 / spec.bpm;
  const barSec = beatSec * spec.beatsPerBar;
  const total = barSec * spec.bars;
  const notes: PlannedNote[] = [];
  const rng = createRng(hashSeed(spec.seed));
  const [c0, c1, c2, c3] = spec.progression;
  // Câu 0 trên hợp âm của ô 1–2; câu 1 và 2 trên hợp âm của ô 3–4 (gọi PRNG theo đúng thứ tự này).
  const phrases = [
    composePhrase(spec, rng, [c0, c1]),
    composePhrase(spec, rng, [c2, c3]),
    composePhrase(spec, rng, [c2, c3]),
  ];

  // Giai điệu: đoạn s dùng câu arrangement[s] (đoạn chẵn luôn là câu 0 để hợp âm khớp).
  for (let s = 0; s < spec.bars / 2; s++) {
    const phrase = phrases[s % 2 === 0 ? 0 : (spec.arrangement[s] ?? 1)] ?? [];
    const sectionStart = s * 2 * barSec;
    for (const n of phrase) {
      const start = sectionStart + n.beat * beatSec;
      const duration = Math.min(n.beats * beatSec * 0.9, total - start);
      notes.push({
        voice: spec.lead,
        note: { startSec: start, durationSec: duration, freq: midiToFreq(degreeToMidi(spec, n.degree)) },
      });
    }
  }

  // Bass theo phách (gốc / bậc 5) và pad giữ hợp âm cả ô nhịp.
  for (let bar = 0; bar < spec.bars; bar++) {
    const chordRoot = spec.progression[bar % 4] ?? 0;
    const barStart = bar * barSec;
    for (let k = 0; k < spec.beatsPerBar; k++) {
      const midi = degreeToMidi(spec, chordRoot + (k % 2 === 0 ? 0 : 4)) - 24;
      notes.push({
        voice: spec.bass,
        note: { startSec: barStart + k * beatSec, durationSec: beatSec * 0.85, freq: midiToFreq(midi) },
      });
    }
    for (const step of [0, 2, 4]) {
      const midi = degreeToMidi(spec, chordRoot + step) - 12;
      notes.push({
        voice: spec.pad,
        note: { startSec: barStart, durationSec: barSec - 0.02, freq: midiToFreq(midi) },
      });
    }
  }

  return { sampleRate: PROCEDURAL_AUDIO_SAMPLE_RATE, seconds: total, notes, peak: 0.7, fadeSec: 0.005, loop: true };
}

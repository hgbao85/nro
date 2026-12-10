// Sinh một âm thanh theo từng bước nhỏ (A-257): bản kế hoạch (`AudioPlan`) liệt kê các nốt theo đúng thứ tự cộng dồn,
// rồi chuẩn hoá đỉnh và vuốt hai đầu. `AudioJob.step(units)` làm tiếp khoảng `units` đơn vị việc (một đơn vị là một
// mẫu của một nốt hoặc của một lượt quét), nên bên gọi chia việc sinh nhạc nền thành nhiều lát ngắn
// (game/audio/synth-slices.ts). Chia lát không đổi mẫu nào: cùng phép tính, cùng thứ tự như sinh một lượt.
import type { Rng } from '../prng';
import type { GeneratedAudio } from './generated-audio';
import { createSamples, fadeEdges, NoteCursor, type Note, type Voice } from './synth';

export interface PlannedNote {
  readonly voice: Voice;
  readonly note: Note;
  readonly rng?: Rng;
}

export interface AudioPlan {
  readonly sampleRate: number;
  readonly seconds: number;
  /** Cộng dồn theo đúng thứ tự này. */
  readonly notes: readonly PlannedNote[];
  /** Đỉnh |mẫu| sau chuẩn hoá (≤ 1). */
  readonly peak: number;
  /** Vuốt tuyến tính về 0 ở hai đầu (giây). */
  readonly fadeSec: number;
  readonly loop: boolean;
}

export interface AudioJob {
  /** Làm tiếp khoảng `units` đơn vị việc (ít nhất một); true khi đã xong. */
  step(units: number): boolean;
  /** Kết quả; ném lỗi nếu chưa xong. */
  result(): GeneratedAudio;
}

type Phase = 'notes' | 'peak' | 'scale' | 'done';

class PlanJob implements AudioJob {
  private readonly out: Float32Array;
  private phase: Phase = 'notes';
  private noteIndex = 0;
  private cursor: NoteCursor | null = null;
  private pos = 0;
  private max = 0;
  private k = 1;

  constructor(private readonly plan: AudioPlan) {
    this.out = createSamples(plan.seconds, plan.sampleRate);
  }

  step(units: number): boolean {
    let left = units;
    do {
      left -= this.advance(left);
    } while (left > 0 && this.phase !== 'done');
    return this.phase === 'done';
  }

  result(): GeneratedAudio {
    if (this.phase !== 'done') throw new Error('audio job not finished');
    return { sampleRate: this.plan.sampleRate, samples: this.out, loop: this.plan.loop };
  }

  /** Làm một phần việc của pha hiện tại; trả số đơn vị đã dùng (≥ 1 để vòng `step` luôn tiến). */
  private advance(units: number): number {
    switch (this.phase) {
      case 'notes':
        return this.renderNotes(units);
      case 'peak':
        return this.scanPeak(units);
      case 'scale':
        return this.scale(units);
      case 'done':
        return 1;
    }
  }

  private renderNotes(units: number): number {
    if (this.cursor === null) {
      const next = this.plan.notes[this.noteIndex];
      if (next === undefined) {
        this.phase = 'peak';
        return 1;
      }
      this.cursor = new NoteCursor(this.out, this.plan.sampleRate, next.voice, next.note, next.rng);
    }
    const used = this.cursor.render(units);
    if (this.cursor.done) {
      this.cursor = null;
      this.noteIndex += 1;
    }
    return Math.max(1, used);
  }

  private scanPeak(units: number): number {
    const s = this.out;
    const from = this.pos;
    const end = Math.min(s.length, from + units);
    let max = this.max;
    for (let i = from; i < end; i++) max = Math.max(max, Math.abs(s[i] ?? 0));
    this.max = max;
    this.pos = end;
    if (end >= s.length) {
      this.pos = 0;
      if (max === 0) this.finish();
      else {
        this.k = this.plan.peak / max;
        this.phase = 'scale';
      }
    }
    return Math.max(1, end - from);
  }

  private scale(units: number): number {
    const s = this.out;
    const k = this.k;
    const from = this.pos;
    const end = Math.min(s.length, from + units);
    for (let i = from; i < end; i++) s[i] = (s[i] ?? 0) * k;
    this.pos = end;
    if (end >= s.length) this.finish();
    return Math.max(1, end - from);
  }

  private finish(): void {
    fadeEdges(this.out, this.plan.sampleRate, this.plan.fadeSec);
    this.phase = 'done';
  }
}

export function createPlanJob(plan: AudioPlan): AudioJob {
  return new PlanJob(plan);
}

/** Chạy hết việc còn lại trong một lượt (tiếng hiệu ứng ngắn, test). */
export function finishAudioJob(job: AudioJob): GeneratedAudio {
  job.step(Number.POSITIVE_INFINITY);
  return job.result();
}

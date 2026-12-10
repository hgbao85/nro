// Âm thanh GĐ1 bằng Web Audio (D-45, ARCHITECTURE.md mục 6.5): hai kênh gain riêng (nhạc nền, hiệu ứng), chỉ phát
// sau thao tác đầu tiên (A-217). Việc nặng làm trước khi người chơi thao tác, không trong handler của thao tác:
// - tác vụ chuẩn bị (`defer`, chạy ngay sau khi màn Game hiện, lúc map còn đang tải): tạo AudioContext rồi `suspend()`
//   (cú bấm "Vào game" có thể đã cho phép context chạy ngay), dựng hai kênh gain, sinh tiếng hiệu ứng (< 1 ms);
// - nhạc nền sinh theo lát trong thời gian rảnh (music-channel.ts, synth-slices.ts, A-257).
// Thao tác đầu tiên chỉ gọi `resume()` và cho kênh nhạc phát (đều không chặn). Thao tác tới trước tác vụ chuẩn bị thì
// context được tạo ngay trong handler như trước. Không có Web Audio (factory trả null hoặc ném lỗi) → im lặng, không lỗi.
import {
  createAudioJob,
  finishAudioJob,
  SFX_KEYS,
  type AudioJob,
  type AudioKey,
  type BgmKey,
  type SfxKey,
} from '../assets/procedural/audio';
import { onFirstGesture, type GestureTarget } from './audio-unlock';
import { MusicChannel, toAudioBuffer } from './music-channel';
import { idleSliceScheduler, runInSlices, type SliceScheduler } from './synth-slices';

export type AudioContextFactory = () => AudioContext | null;
export type Defer = (fn: () => void) => () => void;

/** Hằng thời gian của `setTargetAtTime` khi đổi âm lượng (đổi gần như tức thì, không tách). */
const VOLUME_TIME_CONSTANT = 0.01;

export interface AudioEngineOptions {
  readonly createContext: AudioContextFactory;
  readonly volumes: { music: number; sfx: number };
  readonly gestureTarget: GestureTarget;
  /** Việc sinh âm thanh theo key (mặc định: bộ sinh procedural). */
  readonly createJob?: (key: AudioKey) => AudioJob;
  /** Lịch của tác vụ chuẩn bị (mặc định setTimeout 0). */
  readonly defer?: Defer;
  /** Lịch của từng lát sinh nhạc nền (mặc định requestIdleCallback, không có thì setTimeout 0). */
  readonly slices?: SliceScheduler;
  readonly now?: () => number;
}

/** Factory mặc định của trình duyệt. */
export function createBrowserAudioContext(): AudioContext | null {
  return typeof AudioContext === 'function' ? new AudioContext() : null;
}

const defaultDefer: Defer = (fn) => {
  const id = setTimeout(fn, 0);
  return () => clearTimeout(id);
};

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export class AudioEngine {
  readonly music: MusicChannel;
  private ctx: AudioContext | null = null;
  private contextTried = false;
  private isUnlocked = false;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private readonly sfxBuffers = new Map<SfxKey, AudioBuffer>();
  private musicVolume: number;
  private sfxVolume: number;
  private played = 0;
  private cancelPrepare: (() => void) | null;
  private readonly removeGesture: () => void;
  private readonly createJob: (key: AudioKey) => AudioJob;
  private readonly createContext: AudioContextFactory;

  constructor(opts: AudioEngineOptions) {
    const createJob = opts.createJob ?? createAudioJob;
    const slices = opts.slices ?? idleSliceScheduler;
    const now = opts.now ?? (() => performance.now());
    this.createJob = createJob;
    this.createContext = opts.createContext;
    this.musicVolume = clamp01(opts.volumes.music);
    this.sfxVolume = clamp01(opts.volumes.sfx);
    this.music = new MusicChannel((key: BgmKey, done) => {
      const job = createJob(key);
      return runInSlices(job, slices, now, () => done(job.result()));
    });
    this.removeGesture = onFirstGesture(opts.gestureTarget, () => this.unlock());
    this.cancelPrepare = (opts.defer ?? defaultDefer)(() => {
      this.cancelPrepare = null;
      this.prepareContext();
    });
  }

  /** true sau thao tác đầu tiên đã `resume()` được AudioContext. */
  get unlocked(): boolean {
    return this.isUnlocked;
  }

  /** AudioContext đã được tạo (tạm dừng tới thao tác đầu tiên). */
  get prepared(): boolean {
    return this.ctx !== null;
  }

  get playingMusic(): BgmKey | null {
    return this.music.playing;
  }

  get sfxPlayed(): number {
    return this.played;
  }

  get volumes(): { music: number; sfx: number } {
    return { music: this.musicVolume, sfx: this.sfxVolume };
  }

  /** `GainNode.gain.value` của từng kênh (giá trị đang nghe thấy); null trước khi mở khoá âm thanh. */
  get gains(): { music: number | null; sfx: number | null } {
    if (!this.isUnlocked) return { music: null, sfx: null };
    return { music: this.musicGain?.gain.value ?? null, sfx: this.sfxGain?.gain.value ?? null };
  }

  /** Đổi âm lượng; chỉ kênh có giá trị đổi mới bị chạm tới. Trước khi mở khoá: đặt thẳng giá trị đầu của gain. */
  setVolumes(music: number, sfx: number): void {
    const m = clamp01(music);
    const s = clamp01(sfx);
    if (m !== this.musicVolume) {
      this.musicVolume = m;
      this.applyVolume(this.musicGain, m);
    }
    if (s !== this.sfxVolume) {
      this.sfxVolume = s;
      this.applyVolume(this.sfxGain, s);
    }
  }

  /** Trước khi mở khoá: chỉ nhớ bài (và sinh sẵn mẫu nếu đã có context); cùng bài đang phát thì không phát lại. */
  playMusic(key: BgmKey): void {
    this.music.play(key);
  }

  releaseMusic(key: BgmKey): void {
    this.music.release(key);
  }

  /** Trước khi mở khoá: bỏ qua, không lỗi. */
  playSfx(key: SfxKey): void {
    const ctx = this.ctx;
    const out = this.sfxGain;
    const buffer = this.sfxBuffers.get(key);
    if (!this.isUnlocked || ctx === null || out === null || buffer === undefined) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.onended = () => source.disconnect();
    source.start();
    this.played += 1;
  }

  destroy(): void {
    this.cancelPrepare?.();
    this.cancelPrepare = null;
    this.contextTried = true; // không tạo context sau khi huỷ
    this.removeGesture();
    this.music.destroy();
    this.sfxBuffers.clear();
    const ctx = this.ctx;
    this.ctx = null;
    this.isUnlocked = false;
    this.musicGain = null;
    this.sfxGain = null;
    if (ctx !== null) void ctx.close().catch(() => undefined);
  }

  private applyVolume(gain: GainNode | null, value: number): void {
    const ctx = this.ctx;
    if (gain === null || ctx === null) return;
    if (this.isUnlocked) gain.gain.setTargetAtTime(value, ctx.currentTime, VOLUME_TIME_CONSTANT);
    else gain.gain.value = value;
  }

  /** Tạo AudioContext (một lần), tạm dừng tới thao tác đầu tiên, dựng hai kênh gain, sinh tiếng hiệu ứng. */
  private prepareContext(): AudioContext | null {
    if (this.contextTried) return this.ctx;
    this.contextTried = true;
    let ctx: AudioContext | null;
    try {
      ctx = this.createContext();
    } catch {
      ctx = null;
    }
    if (ctx === null) return null;
    void ctx.suspend().catch(() => undefined);
    const musicGain = ctx.createGain();
    musicGain.gain.value = this.musicVolume;
    musicGain.connect(ctx.destination);
    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.sfxVolume;
    sfxGain.connect(ctx.destination);
    this.ctx = ctx;
    this.musicGain = musicGain;
    this.sfxGain = sfxGain;
    for (const key of SFX_KEYS) this.sfxBuffers.set(key, toAudioBuffer(ctx, finishAudioJob(this.createJob(key))));
    this.music.bind(ctx, musicGain);
    return ctx;
  }

  /** Thao tác đầu tiên: chỉ `resume()` và cho kênh nhạc phát (context thường đã có sẵn từ tác vụ chuẩn bị). */
  private unlock(): void {
    this.cancelPrepare?.();
    this.cancelPrepare = null;
    const ctx = this.prepareContext();
    if (ctx === null) return;
    void ctx.resume().catch(() => undefined);
    this.isUnlocked = true;
    this.music.enable();
  }
}

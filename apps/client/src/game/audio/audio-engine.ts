// Âm thanh GĐ1 bằng Web Audio (D-45, ARCHITECTURE.md mục 6.5): hai kênh gain riêng (nhạc nền, hiệu ứng), chỉ phát
// sau thao tác đầu tiên (AudioContext được tạo ngay trong handler của thao tác đó rồi `resume()`, A-217).
// Không có Web Audio (factory trả null hoặc ném lỗi) → im lặng, không báo lỗi.
import {
  generateAudio,
  SFX_KEYS,
  type AudioKey,
  type BgmKey,
  type GeneratedAudio,
  type SfxKey,
} from '../assets/procedural/audio';
import { onFirstGesture, type GestureTarget } from './audio-unlock';
import { MusicChannel, type Defer } from './music-channel';

export type AudioContextFactory = () => AudioContext | null;

/** Hằng thời gian của `setTargetAtTime` khi đổi âm lượng (đổi gần như tức thì, không tách). */
const VOLUME_TIME_CONSTANT = 0.01;

export interface AudioEngineOptions {
  readonly createContext: AudioContextFactory;
  readonly volumes: { music: number; sfx: number };
  readonly gestureTarget: GestureTarget;
  readonly generate?: (key: AudioKey) => GeneratedAudio;
  readonly defer?: Defer;
}

/** Factory mặc định của trình duyệt. */
export function createBrowserAudioContext(): AudioContext | null {
  return typeof AudioContext === 'function' ? new AudioContext() : null;
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export class AudioEngine {
  readonly music: MusicChannel;
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private readonly sfxBuffers = new Map<SfxKey, AudioBuffer>();
  private musicVolume: number;
  private sfxVolume: number;
  private played = 0;
  private readonly removeGesture: () => void;
  private readonly generate: (key: AudioKey) => GeneratedAudio;
  private readonly createContext: AudioContextFactory;

  constructor(opts: AudioEngineOptions) {
    this.generate = opts.generate ?? generateAudio;
    this.createContext = opts.createContext;
    this.musicVolume = clamp01(opts.volumes.music);
    this.sfxVolume = clamp01(opts.volumes.sfx);
    this.music = new MusicChannel((key) => this.generate(key), opts.defer);
    this.removeGesture = onFirstGesture(opts.gestureTarget, () => this.unlock());
  }

  get unlocked(): boolean {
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

  /** Đổi âm lượng; chỉ kênh có giá trị đổi mới bị chạm tới. */
  setVolumes(music: number, sfx: number): void {
    const m = clamp01(music);
    const s = clamp01(sfx);
    const ctx = this.ctx;
    if (m !== this.musicVolume) {
      this.musicVolume = m;
      if (ctx !== null) this.musicGain?.gain.setTargetAtTime(m, ctx.currentTime, VOLUME_TIME_CONSTANT);
    }
    if (s !== this.sfxVolume) {
      this.sfxVolume = s;
      if (ctx !== null) this.sfxGain?.gain.setTargetAtTime(s, ctx.currentTime, VOLUME_TIME_CONSTANT);
    }
  }

  /** Trước khi mở khoá: chỉ nhớ bài; cùng bài đang phát thì không phát lại. */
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
    if (ctx === null || out === null || buffer === undefined) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.onended = () => source.disconnect();
    source.start();
    this.played += 1;
  }

  destroy(): void {
    this.removeGesture();
    this.music.destroy();
    this.sfxBuffers.clear();
    const ctx = this.ctx;
    this.ctx = null;
    this.musicGain = null;
    this.sfxGain = null;
    if (ctx !== null) void ctx.close().catch(() => undefined);
  }

  private unlock(): void {
    let ctx: AudioContext | null;
    try {
      ctx = this.createContext();
    } catch {
      ctx = null;
    }
    if (ctx === null) return;
    const musicGain = ctx.createGain();
    musicGain.gain.value = this.musicVolume;
    musicGain.connect(ctx.destination);
    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.sfxVolume;
    sfxGain.connect(ctx.destination);
    this.ctx = ctx;
    this.musicGain = musicGain;
    this.sfxGain = sfxGain;
    void ctx.resume().catch(() => undefined);
    for (const key of SFX_KEYS) this.sfxBuffers.set(key, toBuffer(ctx, this.generate(key)));
    this.music.attach(ctx, musicGain);
  }
}

function toBuffer(ctx: AudioContext, audio: GeneratedAudio): AudioBuffer {
  const buffer = ctx.createBuffer(1, audio.samples.length, audio.sampleRate);
  buffer.getChannelData(0).set(audio.samples);
  return buffer;
}

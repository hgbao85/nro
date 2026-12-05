// Kênh nhạc nền (D-45, A-218): mỗi map một bài lặp vòng theo thuộc tính `music`. Đổi bài ở bước 4 của
// ARCHITECTURE.md mục 6.5 (map mới dựng xong): bài cũ giảm âm về 0 trong MUSIC_SWITCH_RAMP_MS rồi dừng, bài mới bắt
// đầu ngay sau đó. Buffer bài cũ chỉ được giải phóng ở bước 5 (`MapAssets.flushReleases()` gọi `release`).
// Mẫu PCM của bài mới được sinh ở một tác vụ sau (không chặn bước dựng map).
import type { BgmKey, GeneratedAudio } from '../assets/procedural/audio';
import { MUSIC_SWITCH_RAMP_MS } from '../game-constants';

export type Defer = (fn: () => void) => () => void;

const defaultDefer: Defer = (fn) => {
  const id = setTimeout(fn, 0);
  return () => clearTimeout(id);
};

interface Playing {
  readonly key: BgmKey;
  readonly source: AudioBufferSourceNode;
  readonly fade: GainNode;
}

export class MusicChannel {
  private ctx: AudioContext | null = null;
  private output: AudioNode | null = null;
  private desiredKey: BgmKey | null = null;
  private current: Playing | null = null;
  private readonly buffers = new Map<BgmKey, AudioBuffer>();
  private cancelPending: (() => void) | null = null;

  constructor(
    private readonly generate: (key: BgmKey) => GeneratedAudio,
    private readonly defer: Defer = defaultDefer,
    private readonly rampMs: number = MUSIC_SWITCH_RAMP_MS,
  ) {}

  /** Bài đang được yêu cầu (nhớ cả khi chưa mở khoá âm thanh). */
  get desired(): BgmKey | null {
    return this.desiredKey;
  }

  /** Bài đang phát thật (đã start source). */
  get playing(): BgmKey | null {
    return this.current?.key ?? null;
  }

  get bufferCount(): number {
    return this.buffers.size;
  }

  hasBuffer(key: BgmKey): boolean {
    return this.buffers.has(key);
  }

  /** Gắn vào AudioContext đã mở khoá; phát bài đã được yêu cầu trước đó. */
  attach(ctx: AudioContext, output: AudioNode): void {
    this.ctx = ctx;
    this.output = output;
    if (this.desiredKey !== null) this.schedule();
  }

  /** Phát bài theo map; cùng bài đang phát (hoặc đang chờ phát) thì không phát lại. */
  play(key: BgmKey): void {
    if (key === this.desiredKey) return;
    this.desiredKey = key;
    if (this.ctx !== null) this.schedule();
  }

  /** Giải phóng buffer của bài không còn dùng (map cũ sau fade-in); bài đang được yêu cầu thì giữ. */
  release(key: BgmKey): void {
    if (key === this.desiredKey) return;
    this.buffers.delete(key);
  }

  destroy(): void {
    this.cancelPending?.();
    this.cancelPending = null;
    if (this.current !== null) this.stopNow(this.current);
    this.current = null;
    this.buffers.clear();
    this.ctx = null;
    this.output = null;
  }

  private schedule(): void {
    this.cancelPending?.();
    this.cancelPending = this.defer(() => {
      this.cancelPending = null;
      this.switchToDesired();
    });
  }

  private switchToDesired(): void {
    const ctx = this.ctx;
    const output = this.output;
    const key = this.desiredKey;
    if (ctx === null || output === null || key === null || this.current?.key === key) return;
    let startAt = ctx.currentTime;
    if (this.current !== null) {
      startAt += this.rampMs / 1000;
      this.fadeOutAndStop(ctx, this.current, startAt);
      this.current = null;
    }
    const fade = ctx.createGain();
    fade.connect(output);
    const source = ctx.createBufferSource();
    source.buffer = this.bufferFor(ctx, key);
    source.loop = true;
    source.connect(fade);
    source.start(startAt);
    this.current = { key, source, fade };
  }

  private bufferFor(ctx: AudioContext, key: BgmKey): AudioBuffer {
    let buffer = this.buffers.get(key);
    if (buffer === undefined) {
      const audio = this.generate(key);
      buffer = ctx.createBuffer(1, audio.samples.length, audio.sampleRate);
      buffer.getChannelData(0).set(audio.samples);
      this.buffers.set(key, buffer);
    }
    return buffer;
  }

  private fadeOutAndStop(ctx: AudioContext, p: Playing, endAt: number): void {
    const gain = p.fade.gain;
    gain.cancelScheduledValues(ctx.currentTime);
    gain.setValueAtTime(gain.value, ctx.currentTime);
    gain.linearRampToValueAtTime(0, endAt);
    p.source.onended = () => {
      p.source.disconnect();
      p.fade.disconnect();
    };
    p.source.stop(endAt);
  }

  private stopNow(p: Playing): void {
    try {
      p.source.stop();
    } catch {
      // source đã dừng
    }
    p.source.disconnect();
    p.fade.disconnect();
  }
}

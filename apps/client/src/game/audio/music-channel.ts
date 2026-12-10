// Kênh nhạc nền (D-45, A-218, A-257): mỗi map một bài lặp vòng theo thuộc tính `music`. Mẫu PCM của bài được yêu cầu
// được sinh theo lát (synth-slices.ts) ngay khi đã có AudioContext (tạo sẵn và tạm dừng, A-217), kể cả trước thao tác
// đầu tiên; nguồn chỉ được phát sau khi mở khoá (`enable`). Đổi bài ở bước 4 của ARCHITECTURE.md mục 6.5 (map mới dựng
// xong): bài cũ giảm âm về 0 trong MUSIC_SWITCH_RAMP_MS rồi dừng, bài mới bắt đầu khi mẫu đã sinh xong nhưng không
// sớm hơn lúc bài cũ dừng (không phát chồng). Buffer bài cũ chỉ được giải phóng ở bước 5 (`MapAssets.flushReleases()`
// gọi `release`).
import type { BgmKey, GeneratedAudio } from '../assets/procedural/audio';
import { MUSIC_SWITCH_RAMP_MS } from '../game-constants';

/** Sinh mẫu của một bài; gọi `done` ở một tác vụ sau, không bao giờ trong hàm gọi. Trả hàm huỷ. */
export type PrepareMusic = (key: BgmKey, done: (audio: GeneratedAudio) => void) => () => void;

interface Playing {
  readonly key: BgmKey;
  readonly source: AudioBufferSourceNode;
  readonly fade: GainNode;
}

interface Pending {
  readonly key: BgmKey;
  cancel: () => void;
}

export class MusicChannel {
  private ctx: AudioContext | null = null;
  private output: AudioNode | null = null;
  private enabled = false;
  private desiredKey: BgmKey | null = null;
  private current: Playing | null = null;
  /** Lúc bài vừa bị giảm âm dừng hẳn (giây của AudioContext); bài sau không bắt đầu sớm hơn. */
  private fadeEndsAt = 0;
  private readonly buffers = new Map<BgmKey, AudioBuffer>();
  private pending: Pending | null = null;

  constructor(
    private readonly prepare: PrepareMusic,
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

  /** Bài đang được sinh mẫu; null khi không sinh gì. */
  get preparing(): BgmKey | null {
    return this.pending?.key ?? null;
  }

  get bufferCount(): number {
    return this.buffers.size;
  }

  hasBuffer(key: BgmKey): boolean {
    return this.buffers.has(key);
  }

  /** Gắn AudioContext (còn tạm dừng): từ đây bài được yêu cầu bắt đầu sinh mẫu, nhưng chưa phát. */
  bind(ctx: AudioContext, output: AudioNode): void {
    this.ctx = ctx;
    this.output = output;
    this.update();
  }

  /** Sau thao tác đầu tiên: được phát; bài đã sinh xong mẫu thì bắt đầu ngay, chưa xong thì bắt đầu khi xong. */
  enable(): void {
    this.enabled = true;
    this.update();
  }

  /** Phát bài theo map; cùng bài đang phát (hoặc đang chờ phát) thì không phát lại. */
  play(key: BgmKey): void {
    if (key === this.desiredKey) return;
    this.desiredKey = key;
    this.update();
  }

  /** Giải phóng buffer của bài không còn dùng (map cũ sau fade-in); bài đang được yêu cầu thì giữ. */
  release(key: BgmKey): void {
    if (key === this.desiredKey) return;
    this.buffers.delete(key);
  }

  destroy(): void {
    this.cancelPending();
    if (this.current !== null) this.stopNow(this.current);
    this.current = null;
    this.buffers.clear();
    this.ctx = null;
    this.output = null;
    this.enabled = false;
  }

  private update(): void {
    const ctx = this.ctx;
    const output = this.output;
    const key = this.desiredKey;
    if (ctx === null || output === null || key === null) return;
    const buffer = this.buffers.get(key);
    if (buffer === undefined) {
      if (this.pending?.key !== key) this.startPreparing(ctx, key);
    } else if (this.pending !== null) {
      this.cancelPending(); // bài khác đang sinh dở không còn được yêu cầu
    }
    if (!this.enabled) return;
    if (this.current !== null && this.current.key !== key) {
      this.fadeOutAndStop(ctx, this.current);
      this.current = null;
    }
    if (buffer !== undefined && this.current === null) this.start(ctx, output, key, buffer);
  }

  private startPreparing(ctx: AudioContext, key: BgmKey): void {
    this.cancelPending();
    const pending: Pending = { key, cancel: () => undefined };
    this.pending = pending;
    pending.cancel = this.prepare(key, (audio) => {
      if (this.pending !== pending) return;
      this.pending = null;
      this.buffers.set(key, toAudioBuffer(ctx, audio));
      this.update();
    });
  }

  private cancelPending(): void {
    const pending = this.pending;
    this.pending = null;
    pending?.cancel();
  }

  private start(ctx: AudioContext, output: AudioNode, key: BgmKey, buffer: AudioBuffer): void {
    const fade = ctx.createGain();
    fade.connect(output);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(fade);
    source.start(Math.max(ctx.currentTime, this.fadeEndsAt));
    this.current = { key, source, fade };
  }

  private fadeOutAndStop(ctx: AudioContext, p: Playing): void {
    const endAt = ctx.currentTime + this.rampMs / 1000;
    const gain = p.fade.gain;
    gain.cancelScheduledValues(ctx.currentTime);
    gain.setValueAtTime(gain.value, ctx.currentTime);
    gain.linearRampToValueAtTime(0, endAt);
    p.source.onended = () => {
      p.source.disconnect();
      p.fade.disconnect();
    };
    p.source.stop(endAt);
    this.fadeEndsAt = endAt;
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

export function toAudioBuffer(ctx: AudioContext, audio: GeneratedAudio): AudioBuffer {
  const buffer = ctx.createBuffer(1, audio.samples.length, audio.sampleRate);
  buffer.getChannelData(0).set(audio.samples);
  return buffer;
}

// AudioEngine với AudioContext giả (D-45, A-217, A-218): chưa thao tác thì chưa có context; thao tác đầu tiên tạo
// và resume context; hai kênh gain độc lập; cùng bài không phát lại; sfx trước khi mở khoá bị bỏ; release giải phóng.
import { describe, expect, it } from 'vitest';
import type { AudioKey, GeneratedAudio } from '../assets/procedural/audio';
import { AudioEngine } from './audio-engine';
import type { Defer } from './music-channel';

class FakeParam {
  value = 1;
  readonly calls: string[] = [];
  setTargetAtTime(v: number): void {
    this.calls.push(`target:${v}`);
    this.value = v;
  }
  setValueAtTime(v: number): void {
    this.calls.push(`set:${v}`);
  }
  linearRampToValueAtTime(v: number, t: number): void {
    this.calls.push(`ramp:${v}@${t}`);
  }
  cancelScheduledValues(): void {
    this.calls.push('cancel');
  }
}

class FakeNode {
  readonly targets: unknown[] = [];
  disconnected = false;
  connect(target: unknown): void {
    this.targets.push(target);
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

class FakeBuffer {
  private readonly data: Float32Array;
  constructor(readonly length: number) {
    this.data = new Float32Array(length);
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;
  start(when = 0): void {
    this.startedAt = when;
  }
  stop(when = 0): void {
    this.stoppedAt = when;
  }
}

class FakeContext {
  currentTime = 10;
  readonly destination = { name: 'destination' };
  resumed = 0;
  closed = false;
  readonly gains: FakeGain[] = [];
  readonly sources: FakeSource[] = [];
  createGain(): FakeGain {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createBufferSource(): FakeSource {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createBuffer(_channels: number, length: number): FakeBuffer {
    return new FakeBuffer(length);
  }
  resume(): Promise<void> {
    this.resumed += 1;
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.closed = true;
    return Promise.resolve();
  }
}

const cheapGenerate = (key: AudioKey): GeneratedAudio => ({
  sampleRate: 22_050,
  samples: new Float32Array(key.startsWith('bgm') ? 64 : 8),
  loop: key.startsWith('bgm'),
});
const immediate: Defer = (fn) => {
  fn();
  return () => undefined;
};

function setup(opts: { factory?: () => FakeContext | null; defer?: Defer } = {}) {
  const contexts: FakeContext[] = [];
  const target = new EventTarget();
  const engine = new AudioEngine({
    createContext: () => {
      const ctx = opts.factory === undefined ? new FakeContext() : opts.factory();
      if (ctx !== null) contexts.push(ctx);
      return ctx as unknown as AudioContext | null;
    },
    volumes: { music: 0.5, sfx: 0.8 },
    gestureTarget: target,
    generate: cheapGenerate,
    defer: opts.defer ?? immediate,
  });
  const gesture = (type = 'keydown'): void => {
    target.dispatchEvent(new Event(type));
  };
  return { engine, contexts, gesture };
}

describe('AudioEngine', () => {
  it('chưa có thao tác: không tạo AudioContext, không phát gì, nhạc được nhớ lại, sfx bị bỏ', () => {
    const { engine, contexts } = setup();
    engine.playMusic('bgm_village');
    engine.playSfx('sfx_jump');
    expect(contexts).toHaveLength(0);
    expect(engine.unlocked).toBe(false);
    expect(engine.playingMusic).toBeNull();
    expect(engine.music.desired).toBe('bgm_village');
    expect(engine.sfxPlayed).toBe(0);
  });

  it('keydown đầu tiên tạo và resume context, dựng hai kênh gain, phát bài đã nhớ; thao tác sau không tạo thêm', () => {
    const { engine, contexts, gesture } = setup();
    engine.playMusic('bgm_village');
    gesture('keydown');
    expect(contexts).toHaveLength(1);
    const ctx = contexts[0];
    expect(ctx?.resumed).toBe(1);
    expect(engine.unlocked).toBe(true);
    const [musicGain, sfxGain] = ctx?.gains ?? [];
    expect(musicGain?.gain.value).toBe(0.5);
    expect(sfxGain?.gain.value).toBe(0.8);
    expect(musicGain?.targets).toEqual([ctx?.destination]);
    expect(engine.playingMusic).toBe('bgm_village');
    const source = ctx?.sources[0];
    expect(source?.loop).toBe(true);
    expect(source?.startedAt).toBe(10);
    gesture('pointerup');
    gesture('touchend');
    expect(contexts).toHaveLength(1);
  });

  it.each(['mousedown', 'pointerup', 'touchend'])('%s cũng mở khoá', (type) => {
    const { engine, gesture } = setup();
    gesture(type);
    expect(engine.unlocked).toBe(true);
  });

  it('đổi âm lượng nhạc chỉ chạm gain nhạc; đổi hiệu ứng chỉ chạm gain hiệu ứng', () => {
    const { engine, contexts, gesture } = setup();
    gesture();
    const [musicGain, sfxGain] = contexts[0]?.gains ?? [];
    engine.setVolumes(0.2, 0.8);
    expect(musicGain?.gain.calls).toEqual(['target:0.2']);
    expect(sfxGain?.gain.calls).toEqual([]);
    engine.setVolumes(0.2, 0.1);
    expect(musicGain?.gain.calls).toEqual(['target:0.2']);
    expect(sfxGain?.gain.calls).toEqual(['target:0.1']);
    engine.setVolumes(7, -1); // kẹp 0..1
    expect(engine.volumes).toEqual({ music: 1, sfx: 0 });
  });

  it('âm lượng đổi trước khi mở khoá được dùng làm giá trị đầu của gain', () => {
    const { engine, contexts, gesture } = setup();
    engine.setVolumes(0.3, 0.4);
    gesture();
    const [musicGain, sfxGain] = contexts[0]?.gains ?? [];
    expect(musicGain?.gain.value).toBe(0.3);
    expect(sfxGain?.gain.value).toBe(0.4);
  });

  it('cùng bài đang phát thì không phát lại', () => {
    const { engine, contexts, gesture } = setup();
    gesture();
    engine.playMusic('bgm_village');
    engine.playMusic('bgm_village');
    expect(contexts[0]?.sources).toHaveLength(1);
  });

  it('sfx sau khi mở khoá đi vào kênh hiệu ứng và được đếm', () => {
    const { engine, contexts, gesture } = setup();
    gesture();
    engine.playSfx('sfx_jump');
    engine.playSfx('sfx_ui_click');
    const ctx = contexts[0];
    const sfxGain = ctx?.gains[1];
    expect(engine.sfxPlayed).toBe(2);
    expect(ctx?.sources.every((s) => s.targets[0] === sfxGain && s.startedAt !== null)).toBe(true);
  });

  it('đổi bài: bài cũ giảm về 0 trong 300 ms rồi dừng, bài mới bắt đầu sau đó; release giải phóng buffer bài cũ', () => {
    const { engine, contexts, gesture } = setup();
    gesture();
    engine.playMusic('bgm_village');
    engine.playMusic('bgm_meadow');
    const ctx = contexts[0];
    const [oldSource, newSource] = ctx?.sources ?? [];
    expect(oldSource?.stoppedAt).toBeCloseTo(10.3, 6);
    const oldFade = ctx?.gains[2];
    expect(oldFade?.gain.calls).toContain('ramp:0@10.3');
    expect(newSource?.startedAt).toBeCloseTo(10.3, 6);
    expect(engine.playingMusic).toBe('bgm_meadow');
    expect(engine.music.bufferCount).toBe(2);
    engine.releaseMusic('bgm_village');
    expect(engine.music.hasBuffer('bgm_village')).toBe(false);
    engine.releaseMusic('bgm_meadow'); // đang phát → giữ
    expect(engine.music.hasBuffer('bgm_meadow')).toBe(true);
  });

  it('mẫu nhạc được sinh ở tác vụ sau (không chặn bước dựng map)', () => {
    const pending: (() => void)[] = [];
    const { engine, contexts, gesture } = setup({
      defer: (fn) => {
        pending.push(fn);
        return () => undefined;
      },
    });
    gesture();
    engine.playMusic('bgm_meadow');
    expect(contexts[0]?.sources).toHaveLength(0);
    pending.forEach((fn) => fn());
    expect(engine.playingMusic).toBe('bgm_meadow');
  });

  it('không có Web Audio (factory trả null hoặc ném lỗi): im lặng, không lỗi', () => {
    const none = setup({ factory: () => null });
    none.gesture();
    none.engine.playSfx('sfx_jump');
    none.engine.playMusic('bgm_village');
    expect(none.engine.unlocked).toBe(false);
    expect(none.engine.sfxPlayed).toBe(0);
    const throwing = setup({
      factory: () => {
        throw new Error('not allowed');
      },
    });
    expect(() => throwing.gesture()).not.toThrow();
    expect(throwing.engine.unlocked).toBe(false);
  });

  it('destroy: đóng context, gỡ listener thao tác', () => {
    const a = setup();
    a.gesture();
    a.engine.destroy();
    expect(a.contexts[0]?.closed).toBe(true);
    expect(a.engine.unlocked).toBe(false);
    const b = setup();
    b.engine.destroy();
    b.gesture();
    expect(b.contexts).toHaveLength(0);
  });
});

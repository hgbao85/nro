// Đồ giả cho test của game/audio: AudioContext giả (ghi lại node, lịch gain, start/stop, suspend/resume), việc sinh âm
// thanh giả đếm từng bước, lịch lát chạy tay và đồng hồ giả (mỗi bước sinh tốn 1 ms).
import type { AudioJob, AudioKey } from '../../assets/procedural/audio';
import type { AudioContextFactory, Defer } from '../audio-engine';
import type { SliceScheduler } from '../synth-slices';

export class FakeParam {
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

export class FakeNode {
  readonly targets: unknown[] = [];
  disconnected = false;
  connect(target: unknown): void {
    this.targets.push(target);
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam();
}

export class FakeBuffer {
  private readonly data: Float32Array;
  constructor(readonly length: number) {
    this.data = new Float32Array(length);
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

export class FakeSource extends FakeNode {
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

export class FakeContext {
  currentTime = 10;
  /** Như Chromium khi trang đã có cú bấm trước đó ("Vào game"): context chạy ngay khi tạo. */
  state: 'running' | 'suspended' | 'closed' = 'running';
  readonly destination = { name: 'destination' };
  /** 'suspend' | 'resume' | 'close' theo thứ tự gọi. */
  readonly calls: string[] = [];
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
  suspend(): Promise<void> {
    this.calls.push('suspend');
    this.state = 'suspended';
    return Promise.resolve();
  }
  resume(): Promise<void> {
    this.calls.push('resume');
    this.state = 'running';
    return Promise.resolve();
  }
  close(): Promise<void> {
    this.calls.push('close');
    this.state = 'closed';
    return Promise.resolve();
  }
}

/** Factory đếm số lần gọi; `make` trả context giả, null (không có Web Audio) hoặc ném lỗi. */
export function fakeFactory(make: () => FakeContext | null = () => new FakeContext()) {
  const contexts: FakeContext[] = [];
  let calls = 0;
  const create: AudioContextFactory = () => {
    calls += 1;
    const ctx = make();
    if (ctx !== null) contexts.push(ctx);
    return ctx as unknown as AudioContext | null;
  };
  return {
    create,
    contexts,
    get calls(): number {
      return calls;
    },
  };
}

/** Đồng hồ giả (ms); FakeJobs cộng `msPerStep` mỗi bước sinh. */
export class FakeClock {
  t = 0;
  readonly now = (): number => this.t;
}

/** Việc sinh giả: nhạc nền xong sau `bgmSteps` bước, tiếng hiệu ứng sau 1 bước; đếm bước (tổng và theo key). */
export class FakeJobs {
  readonly created: AudioKey[] = [];
  readonly stepsByKey = new Map<AudioKey, number>();
  steps = 0;

  constructor(
    private readonly clock: FakeClock,
    private readonly bgmSteps = 10,
    private readonly msPerStep = 1,
  ) {}

  readonly create = (key: AudioKey): AudioJob => {
    this.created.push(key);
    const bgm = key.startsWith('bgm');
    const total = bgm ? this.bgmSteps : 1;
    const samples = new Float32Array(bgm ? 64 : 8);
    let done = 0;
    return {
      step: () => {
        if (done < total) {
          done += 1;
          this.steps += 1;
          this.stepsByKey.set(key, (this.stepsByKey.get(key) ?? 0) + 1);
          this.clock.t += this.msPerStep;
        }
        return done >= total;
      },
      result: () => {
        if (done < total) throw new Error('fake job not finished');
        return { sampleRate: 22_050, samples, loop: bgm };
      },
    };
  };
}

/** Lịch lát chạy tay: `runNext()` chạy một lát với ngân sách cho trước, `flush()` chạy tới khi hết lát. */
export class ManualSlices {
  private queue: { run: (budgetMs: number) => void; cancelled: boolean }[] = [];
  readonly schedule: SliceScheduler = (run) => {
    const entry = { run, cancelled: false };
    this.queue.push(entry);
    return () => {
      entry.cancelled = true;
    };
  };

  get pending(): number {
    return this.queue.filter((e) => !e.cancelled).length;
  }

  runNext(budgetMs = 4): boolean {
    for (;;) {
      const entry = this.queue.shift();
      if (entry === undefined) return false;
      if (entry.cancelled) continue;
      entry.run(budgetMs);
      return true;
    }
  }

  flush(budgetMs = 4): number {
    let n = 0;
    while (this.runNext(budgetMs)) n += 1;
    return n;
  }
}

/** Lịch chạy tay cho tác vụ chuẩn bị. */
export class ManualDefer {
  private queue: { fn: () => void; cancelled: boolean }[] = [];
  readonly defer: Defer = (fn) => {
    const entry = { fn, cancelled: false };
    this.queue.push(entry);
    return () => {
      entry.cancelled = true;
    };
  };

  get pending(): number {
    return this.queue.filter((e) => !e.cancelled).length;
  }

  run(): void {
    for (const entry of this.queue.splice(0)) if (!entry.cancelled) entry.fn();
  }
}

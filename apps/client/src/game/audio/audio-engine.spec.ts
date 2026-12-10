// AudioEngine với AudioContext giả (D-45, A-217, A-257): context được tạo sẵn ở tác vụ chuẩn bị (sau khi màn Game hiện)
// và tạm dừng ngay; nhạc nền sinh theo lát trước thao tác đầu tiên; thao tác đầu tiên chỉ `resume()` và phát (không tạo
// context, không chạy bước sinh nào); hai kênh gain độc lập (đọc lại qua `gains`, null trước khi mở khoá); sfx trước
// khi mở khoá bị bỏ; không có Web Audio thì im lặng và không sinh gì.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_SYNTH_SLICE_MS } from '../game-constants';
import { AudioEngine, createBrowserAudioContext } from './audio-engine';
import { FakeClock, FakeContext, fakeFactory, FakeJobs, ManualDefer, ManualSlices } from './testing/fake-audio';

function setup(opts: { make?: () => FakeContext | null; bgmSteps?: number } = {}) {
  const factory = fakeFactory(opts.make);
  const clock = new FakeClock();
  const jobs = new FakeJobs(clock, opts.bgmSteps ?? 10);
  const slices = new ManualSlices();
  const prepare = new ManualDefer();
  const target = new EventTarget();
  const engine = new AudioEngine({
    createContext: factory.create,
    volumes: { music: 0.5, sfx: 0.8 },
    gestureTarget: target,
    createJob: jobs.create,
    defer: prepare.defer,
    slices: slices.schedule,
    now: clock.now,
  });
  const gesture = (type = 'keydown'): void => {
    target.dispatchEvent(new Event(type));
  };
  return { engine, factory, jobs, slices, prepare, gesture };
}

describe('AudioEngine: tạo sẵn context, thao tác đầu tiên chỉ resume', () => {
  it('trước tác vụ chuẩn bị: chưa có context, không sinh gì; nhạc được nhớ, sfx bị bỏ', () => {
    const { engine, factory, jobs } = setup();
    engine.playMusic('bgm_village');
    engine.playSfx('sfx_jump');
    expect(factory.calls).toBe(0);
    expect(jobs.created).toEqual([]);
    expect(engine.prepared).toBe(false);
    expect(engine.unlocked).toBe(false);
    expect(engine.music.desired).toBe('bgm_village');
    expect(engine.sfxPlayed).toBe(0);
  });

  it('tác vụ chuẩn bị: tạo một context rồi suspend, dựng hai kênh gain, sinh sfx; chưa mở khoá, chưa phát', () => {
    const { engine, factory, jobs, prepare } = setup();
    engine.playMusic('bgm_village');
    prepare.run();
    expect(factory.calls).toBe(1);
    const ctx = factory.contexts[0];
    expect(ctx?.calls).toEqual(['suspend']);
    expect(ctx?.state).toBe('suspended');
    const [musicGain, sfxGain] = ctx?.gains ?? [];
    expect(musicGain?.gain.value).toBe(0.5);
    expect(sfxGain?.gain.value).toBe(0.8);
    expect(musicGain?.targets).toEqual([ctx?.destination]);
    expect(sfxGain?.targets).toEqual([ctx?.destination]);
    expect(jobs.created).toEqual(['sfx_jump', 'sfx_ui_click', 'bgm_village']);
    expect(engine.music.preparing).toBe('bgm_village'); // nhạc nền sinh theo lát, chưa xong
    expect(engine.prepared).toBe(true);
    expect(engine.unlocked).toBe(false);
    expect(engine.gains).toEqual({ music: null, sfx: null });
    engine.playSfx('sfx_jump');
    expect(engine.sfxPlayed).toBe(0);
    expect(ctx?.sources).toHaveLength(0);
  });

  it('nhạc nền sinh theo lát: mỗi lát dừng khi hết ngân sách thời gian; xong trước thao tác thì vẫn chưa phát', () => {
    const { engine, jobs, slices, prepare } = setup({ bgmSteps: 10 });
    engine.playMusic('bgm_village');
    prepare.run();
    const perSlice: number[] = [];
    let before = jobs.steps;
    while (slices.runNext(AUDIO_SYNTH_SLICE_MS)) {
      perSlice.push(jobs.steps - before);
      before = jobs.steps;
    }
    expect(perSlice).toEqual([4, 4, 2]); // 1 ms mỗi bước, ngân sách 4 ms
    expect(engine.music.hasBuffer('bgm_village')).toBe(true);
    expect(engine.music.preparing).toBeNull();
    expect(engine.playingMusic).toBeNull();
  });

  it('thao tác đầu tiên khi mọi thứ đã sẵn: không tạo context, không chạy bước sinh nào; chỉ resume và phát', () => {
    const { engine, factory, jobs, slices, prepare, gesture } = setup();
    engine.playMusic('bgm_village');
    prepare.run();
    slices.flush();
    const steps = jobs.steps;
    const created = jobs.created.length;
    gesture('keydown');
    expect(factory.calls).toBe(1);
    expect(jobs.steps).toBe(steps);
    expect(jobs.created).toHaveLength(created);
    const ctx = factory.contexts[0];
    expect(ctx?.calls).toEqual(['suspend', 'resume']);
    expect(engine.unlocked).toBe(true);
    expect(engine.playingMusic).toBe('bgm_village');
    const source = ctx?.sources[0];
    expect(source?.loop).toBe(true);
    expect(source?.startedAt).toBe(10);
    expect(engine.gains).toEqual({ music: 0.5, sfx: 0.8 });
    gesture('pointerup');
    gesture('touchend');
    expect(ctx?.calls).toEqual(['suspend', 'resume']);
    expect(ctx?.sources).toHaveLength(1);
  });

  it('thao tác tới khi nhạc nền còn đang sinh: handler không chạy bước nào; nhạc bắt đầu ở lát cuối', () => {
    const { engine, jobs, slices, prepare, gesture, factory } = setup({ bgmSteps: 10 });
    engine.playMusic('bgm_village');
    prepare.run();
    slices.runNext();
    const steps = jobs.steps;
    gesture();
    expect(jobs.steps).toBe(steps);
    expect(engine.unlocked).toBe(true);
    expect(engine.playingMusic).toBeNull();
    slices.flush();
    expect(engine.playingMusic).toBe('bgm_village');
    expect(factory.contexts[0]?.sources[0]?.startedAt).toBe(10);
  });

  it('thao tác tới trước tác vụ chuẩn bị: context tạo ngay trong handler rồi resume; tác vụ chuẩn bị bị huỷ', () => {
    const { engine, factory, prepare, gesture } = setup();
    gesture();
    expect(factory.calls).toBe(1);
    expect(factory.contexts[0]?.calls).toEqual(['suspend', 'resume']);
    expect(factory.contexts[0]?.state).toBe('running');
    expect(engine.unlocked).toBe(true);
    expect(prepare.pending).toBe(0);
    prepare.run();
    expect(factory.calls).toBe(1);
  });

  it.each(['mousedown', 'pointerup', 'touchend'])('%s cũng mở khoá', (type) => {
    const { engine, prepare, gesture } = setup();
    prepare.run();
    gesture(type);
    expect(engine.unlocked).toBe(true);
  });

  it('đổi âm lượng sau khi mở khoá: chỉ chạm gain của kênh đổi; kẹp 0..1', () => {
    const { engine, factory, prepare, gesture } = setup();
    prepare.run();
    gesture();
    const [musicGain, sfxGain] = factory.contexts[0]?.gains ?? [];
    engine.setVolumes(0.2, 0.8);
    expect(musicGain?.gain.calls).toEqual(['target:0.2']);
    expect(sfxGain?.gain.calls).toEqual([]);
    engine.setVolumes(0.2, 0.1);
    expect(musicGain?.gain.calls).toEqual(['target:0.2']);
    expect(sfxGain?.gain.calls).toEqual(['target:0.1']);
    engine.setVolumes(7, -1);
    expect(engine.volumes).toEqual({ music: 1, sfx: 0 });
  });

  it('âm lượng đổi trước khi mở khoá (trước hay sau tác vụ chuẩn bị) là giá trị đầu của gain, không lịch tự động', () => {
    const early = setup();
    early.engine.setVolumes(0.3, 0.4);
    early.prepare.run();
    early.gesture();
    expect(early.engine.gains).toEqual({ music: 0.3, sfx: 0.4 });
    const late = setup();
    late.prepare.run();
    late.engine.setVolumes(0.3, 0.4);
    const [musicGain, sfxGain] = late.factory.contexts[0]?.gains ?? [];
    expect(musicGain?.gain.calls).toEqual([]);
    expect(sfxGain?.gain.calls).toEqual([]);
    late.gesture();
    expect(late.engine.gains).toEqual({ music: 0.3, sfx: 0.4 });
  });

  it('gains: null trước khi mở khoá; sau đó là GainNode.gain.value của từng kênh; null lại sau destroy', () => {
    const { engine, prepare, gesture } = setup();
    prepare.run();
    expect(engine.gains).toEqual({ music: null, sfx: null });
    gesture();
    engine.setVolumes(0.25, 0.8);
    expect(engine.gains).toEqual({ music: 0.25, sfx: 0.8 });
    engine.setVolumes(0.25, 0.6);
    expect(engine.gains).toEqual({ music: 0.25, sfx: 0.6 });
    engine.destroy();
    expect(engine.gains).toEqual({ music: null, sfx: null });
  });

  it('sfx sau khi mở khoá đi vào kênh hiệu ứng và được đếm', () => {
    const { engine, factory, prepare, gesture } = setup();
    prepare.run();
    gesture();
    engine.playSfx('sfx_jump');
    engine.playSfx('sfx_ui_click');
    const ctx = factory.contexts[0];
    const sfxGain = ctx?.gains[1];
    expect(engine.sfxPlayed).toBe(2);
    expect(ctx?.sources.every((s) => s.targets[0] === sfxGain && s.startedAt !== null)).toBe(true);
  });

  it('không có Web Audio (factory trả null hoặc ném lỗi): im lặng, không lỗi, không sinh nhạc nền', () => {
    const none = setup({ make: () => null });
    none.engine.playMusic('bgm_village');
    none.prepare.run();
    none.gesture();
    none.engine.playSfx('sfx_jump');
    expect(none.engine.unlocked).toBe(false);
    expect(none.engine.sfxPlayed).toBe(0);
    expect(none.jobs.created).toEqual([]);
    expect(none.slices.pending).toBe(0);
    expect(none.factory.calls).toBe(1); // thử một lần, không thử lại ở thao tác
    const throwing = setup({
      make: () => {
        throw new Error('not allowed');
      },
    });
    expect(() => throwing.gesture()).not.toThrow();
    expect(throwing.engine.unlocked).toBe(false);
    expect(throwing.engine.gains).toEqual({ music: null, sfx: null });
  });

  it('destroy: đóng context, huỷ lát đang chờ và tác vụ chuẩn bị, gỡ listener thao tác', () => {
    const a = setup();
    a.engine.playMusic('bgm_village');
    a.prepare.run();
    a.gesture();
    expect(a.slices.pending).toBe(1);
    a.engine.destroy();
    expect(a.factory.contexts[0]?.calls).toContain('close');
    expect(a.engine.unlocked).toBe(false);
    expect(a.slices.pending).toBe(0);
    const b = setup();
    b.engine.destroy();
    expect(b.prepare.pending).toBe(0);
    b.prepare.run();
    b.gesture();
    expect(b.factory.calls).toBe(0);
  });
});

describe('AudioEngine với lịch mặc định (setTimeout khi không có requestIdleCallback)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('trình duyệt không có AudioContext (WebKit của Playwright trên Windows): factory mặc định trả null, im lặng', () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', undefined);
    expect(createBrowserAudioContext()).toBeNull();
    const clock = new FakeClock();
    const jobs = new FakeJobs(clock);
    const target = new EventTarget();
    const engine = new AudioEngine({
      createContext: createBrowserAudioContext,
      volumes: { music: 0.5, sfx: 0.8 },
      gestureTarget: target,
      createJob: jobs.create,
      now: clock.now,
    });
    engine.playMusic('bgm_village');
    vi.runAllTimers();
    target.dispatchEvent(new Event('keydown'));
    vi.runAllTimers();
    expect(engine.prepared).toBe(false);
    expect(engine.unlocked).toBe(false);
    expect(engine.playingMusic).toBeNull();
    expect(engine.gains).toEqual({ music: null, sfx: null });
    expect(jobs.created).toEqual([]);
    engine.destroy();
  });

  it('chuẩn bị ở tác vụ sau; mỗi lát sinh là một tác vụ setTimeout riêng, ≤ ngân sách', () => {
    vi.useFakeTimers();
    const factory = fakeFactory();
    const clock = new FakeClock();
    const jobs = new FakeJobs(clock, 9);
    const engine = new AudioEngine({
      createContext: factory.create,
      volumes: { music: 0.5, sfx: 0.8 },
      gestureTarget: new EventTarget(),
      createJob: jobs.create,
      now: clock.now,
    });
    engine.playMusic('bgm_meadow');
    expect(factory.calls).toBe(0);
    vi.advanceTimersToNextTimer(); // tác vụ chuẩn bị
    expect(factory.calls).toBe(1);
    expect(jobs.stepsByKey.get('bgm_meadow')).toBeUndefined();
    const perTask: number[] = [];
    while (engine.music.preparing !== null) {
      const before = jobs.stepsByKey.get('bgm_meadow') ?? 0;
      vi.advanceTimersToNextTimer();
      perTask.push((jobs.stepsByKey.get('bgm_meadow') ?? 0) - before);
    }
    expect(perTask).toEqual([AUDIO_SYNTH_SLICE_MS, AUDIO_SYNTH_SLICE_MS, 1]);
    expect(engine.music.hasBuffer('bgm_meadow')).toBe(true);
    engine.destroy();
  });
});

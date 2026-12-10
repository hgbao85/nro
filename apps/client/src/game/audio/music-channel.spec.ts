// Kênh nhạc nền (D-45, A-218, A-257): chưa gắn context thì không sinh gì; đã gắn thì sinh trước, chỉ phát sau `enable`;
// cùng bài không phát lại; đổi bài: bài cũ giảm về 0 trong 300 ms rồi dừng, bài mới bắt đầu khi mẫu xong nhưng không
// sớm hơn lúc bài cũ dừng; đổi bài giữa chừng huỷ việc sinh dở; release giải phóng buffer bài không còn yêu cầu.
import { describe, expect, it } from 'vitest';
import type { BgmKey, GeneratedAudio } from '../assets/procedural/audio';
import { MusicChannel } from './music-channel';
import { FakeContext } from './testing/fake-audio';

/** Việc sinh chạy tay: `finish(key)` hoàn tất việc đang chờ của key đó. */
class ManualPrepare {
  readonly requested: BgmKey[] = [];
  readonly cancelled: BgmKey[] = [];
  private readonly waiting = new Map<BgmKey, (audio: GeneratedAudio) => void>();

  readonly prepare = (key: BgmKey, done: (audio: GeneratedAudio) => void): (() => void) => {
    this.requested.push(key);
    this.waiting.set(key, done);
    return () => {
      if (this.waiting.delete(key)) this.cancelled.push(key);
    };
  };

  finish(key: BgmKey): void {
    const done = this.waiting.get(key);
    if (done === undefined) throw new Error(`no pending job for ${key}`);
    this.waiting.delete(key);
    done({ sampleRate: 22_050, samples: new Float32Array(32), loop: true });
  }
}

function setup() {
  const jobs = new ManualPrepare();
  const channel = new MusicChannel(jobs.prepare);
  const ctx = new FakeContext();
  const output = ctx.createGain();
  const bind = (): void => channel.bind(ctx as unknown as AudioContext, output as unknown as AudioNode);
  return { jobs, channel, ctx, output, bind };
}

describe('MusicChannel', () => {
  it('chưa gắn context: chỉ nhớ bài, không sinh gì', () => {
    const { jobs, channel } = setup();
    channel.play('bgm_village');
    channel.enable();
    expect(channel.desired).toBe('bgm_village');
    expect(jobs.requested).toEqual([]);
    expect(channel.playing).toBeNull();
  });

  it('gắn context: sinh trước nhưng chưa phát; enable sau khi xong thì phát ngay vào kênh nhạc, lặp vòng', () => {
    const { jobs, channel, ctx, output, bind } = setup();
    channel.play('bgm_village');
    bind();
    expect(jobs.requested).toEqual(['bgm_village']);
    expect(channel.preparing).toBe('bgm_village');
    jobs.finish('bgm_village');
    expect(channel.hasBuffer('bgm_village')).toBe(true);
    expect(channel.playing).toBeNull();
    expect(ctx.sources).toHaveLength(0);
    channel.enable();
    expect(channel.playing).toBe('bgm_village');
    const source = ctx.sources[0];
    expect(source?.loop).toBe(true);
    expect(source?.startedAt).toBe(10);
    expect(ctx.gains[1]?.targets).toEqual([output]); // fade riêng của bài → kênh nhạc
  });

  it('cùng bài đang phát hoặc đang sinh thì không sinh lại, không phát lại', () => {
    const { jobs, channel, ctx, bind } = setup();
    bind();
    channel.enable();
    channel.play('bgm_village');
    channel.play('bgm_village');
    expect(jobs.requested).toEqual(['bgm_village']);
    jobs.finish('bgm_village');
    channel.play('bgm_village');
    expect(ctx.sources).toHaveLength(1);
    expect(jobs.requested).toEqual(['bgm_village']);
  });

  it('đổi bài: bài cũ giảm về 0 trong 300 ms rồi dừng, bài mới bắt đầu đúng lúc đó; release giải phóng bài cũ', () => {
    const { jobs, channel, ctx, bind } = setup();
    bind();
    channel.enable();
    channel.play('bgm_village');
    jobs.finish('bgm_village');
    channel.play('bgm_meadow');
    const [oldSource] = ctx.sources;
    expect(oldSource?.stoppedAt).toBeCloseTo(10.3, 6);
    expect(ctx.gains[1]?.gain.calls).toContain('ramp:0@10.3');
    expect(channel.playing).toBeNull(); // bài mới chưa sinh xong: không phát chồng
    jobs.finish('bgm_meadow');
    const newSource = ctx.sources[1];
    expect(newSource?.startedAt).toBeCloseTo(10.3, 6);
    expect(channel.playing).toBe('bgm_meadow');
    expect(channel.bufferCount).toBe(2);
    channel.release('bgm_village');
    expect(channel.hasBuffer('bgm_village')).toBe(false);
    channel.release('bgm_meadow'); // đang được yêu cầu → giữ
    expect(channel.hasBuffer('bgm_meadow')).toBe(true);
  });

  it('bài mới sinh xong sau lúc bài cũ đã dừng: bắt đầu ngay khi xong', () => {
    const { jobs, channel, ctx, bind } = setup();
    bind();
    channel.enable();
    channel.play('bgm_village');
    jobs.finish('bgm_village');
    channel.play('bgm_meadow');
    ctx.currentTime = 11.5;
    jobs.finish('bgm_meadow');
    expect(ctx.sources[1]?.startedAt).toBe(11.5);
  });

  it('đổi bài khi bài trước còn đang sinh: huỷ việc sinh dở, chỉ sinh bài mới', () => {
    const { jobs, channel, bind } = setup();
    bind();
    channel.play('bgm_village');
    channel.play('bgm_meadow');
    expect(jobs.cancelled).toEqual(['bgm_village']);
    expect(channel.preparing).toBe('bgm_meadow');
    expect(() => jobs.finish('bgm_village')).toThrow();
  });

  it('quay lại bài đã có buffer khi bài khác đang sinh: huỷ việc sinh kia, phát bài có sẵn', () => {
    const { jobs, channel, ctx, bind } = setup();
    bind();
    channel.enable();
    channel.play('bgm_village');
    jobs.finish('bgm_village');
    channel.play('bgm_meadow');
    channel.play('bgm_village');
    expect(jobs.cancelled).toEqual(['bgm_meadow']);
    expect(channel.preparing).toBeNull();
    expect(channel.playing).toBe('bgm_village');
    expect(ctx.sources[1]?.startedAt).toBeCloseTo(10.3, 6); // sau khi lượt cũ của chính bài này giảm âm xong
  });

  it('destroy: dừng bài đang phát, xoá buffer; huỷ việc sinh đang chờ', () => {
    const a = setup();
    a.bind();
    a.channel.enable();
    a.channel.play('bgm_village');
    a.jobs.finish('bgm_village');
    a.channel.destroy();
    expect(a.ctx.sources[0]?.disconnected).toBe(true);
    expect(a.channel.bufferCount).toBe(0);
    expect(a.channel.playing).toBeNull();
    const b = setup();
    b.bind();
    b.channel.play('bgm_meadow');
    b.channel.destroy();
    expect(b.jobs.cancelled).toEqual(['bgm_meadow']);
    expect(b.channel.preparing).toBeNull();
  });
});

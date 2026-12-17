import { describe, expect, it } from 'vitest';
import { analyzeBots, analyzeServer, type BotRaw } from './analysis';
import { metrics, sample } from './testing/fixtures';

const raw = (index: number, eid: number | null, over: Partial<BotRaw> = {}): BotRaw => ({
  index,
  username: `bot00${index}`,
  eid,
  snapshots: 2000,
  movingSnapshots: 1500,
  maxDownPerSec: 9000,
  maxUpPerSec: 900,
  chat: { sent: 3, ok: 3, rejected: 0 },
  ...over,
});

describe('analyzeServer', () => {
  it('cửa sổ 10 s, tick Hz chưa làm tròn, luật p99, CPU server, RSS lớn nhất', () => {
    // 21 mẫu mỗi 1 s; 10 s đầu đủ 200 tick, 10 s sau thiếu 1 tick (19,9 Hz) và có 2 tick chậm.
    const samples = Array.from({ length: 21 }, (_, i) =>
      sample(
        i * 1000,
        metrics(
          {
            monoMs: i * 1000,
            ticksRan: i <= 10 ? i * 20 : i * 20 - 1,
            ticksSlow: i >= 15 ? 2 : 0,
            bytesSent: i * 100_000,
            bytesRecv: i * 10_000,
            clientMs: i * 20_000,
          },
          [],
          i * 50_000,
        ),
      ),
    );
    const s = analyzeServer(samples, 1);
    expect(s.samples).toBe(21);
    expect(s.pollFailures).toBe(1);
    expect(s.windows.map((w) => w.tickHz)).toEqual([20, 19.9]);
    expect(s.windows[0]?.p99Ok).toBe(true);
    expect(s.windows[1]?.p99Ok).toBe(false); // 2 tick chậm > floor(199 / 100) = 1
    expect(s.whole?.ran).toBe(399);
    expect(s.whole?.p99Ok).toBe(true); // 2 ≤ floor(399 / 100) = 3
    expect(s.whole?.tickHz).toBeCloseTo(19.95, 5);
    expect(s.whole?.bytesSentPerClientPerSec).toBe(5000);
    expect(s.whole?.bytesRecvPerClientPerSec).toBe(500);
    expect(s.cpuPercentOfOneCore).toBe(5);
    expect(s.rssMaxBytes).toBe(100_000_000);
  });

  it('không đủ 2 mẫu → không có cửa sổ', () => {
    const s = analyzeServer([sample(0, metrics({}))], 0);
    expect(s.whole).toBeNull();
    expect(s.windows).toEqual([]);
  });
});

describe('analyzeBots', () => {
  const start = sample(0, metrics({ monoMs: 0 }, [{ eid: 1, bytesSent: 1000, bytesRecv: 100 }]), {
    1: { down: 2000, up: 300 },
  });
  const end = sample(
    10_000,
    metrics({ monoMs: 10_000 }, [
      { eid: 1, bytesSent: 101_000, bytesRecv: 10_100 },
      { eid: 2, bytesSent: 5, bytesRecv: 5 },
    ]),
    { 1: { down: 98_000 + 2000 + 1000, up: 10_300 }, 2: { down: 1, up: 1 } },
  );

  it('byte của bot và server theo eid, chênh lệch tương đối, B/s mỗi bot', () => {
    const { bots, agreement } = analyzeBots(start, end, [raw(1, 1), raw(2, null)], [], { RATE_LIMITED: 2 });
    expect(bots.count).toBe(2);
    expect(bots.entered).toBe(1);
    const b1 = bots.perBot[0];
    expect(b1?.server).toEqual({ down: 100_000, up: 10_000 });
    expect(b1?.bot).toEqual({ down: 99_000, up: 10_000 });
    expect(b1?.relDiff?.down).toBeCloseTo(0.01, 6);
    expect(b1?.relDiff?.up).toBe(0);
    expect(b1?.downPerSec).toBe(9900);
    expect(b1?.snapshotsPerSec).toBe(200);
    expect(b1?.movingFraction).toBe(0.75);
    expect(bots.perBot[1]).toMatchObject({ eid: null, server: null, relDiff: null, bot: { down: 0, up: 0 } });
    expect(bots.socketErrors).toEqual({ RATE_LIMITED: 2 });
    expect(agreement.botsMatched).toBe(1);
    expect(agreement.down).toEqual({ server: 100_000, bots: 99_000, relDiff: 0.01 });
    expect(agreement.perBotMaxRelDiff.down).toBeCloseTo(0.01, 6);
  });

  it('eid vắng ở một mẫu → không so được bot đó', () => {
    const { bots, agreement } = analyzeBots(start, end, [raw(2, 2)], [], {});
    expect(bots.perBot[0]?.server).toBeNull();
    expect(agreement.botsMatched).toBe(0);
    expect(agreement.down.relDiff).toBe(0);
  });
});

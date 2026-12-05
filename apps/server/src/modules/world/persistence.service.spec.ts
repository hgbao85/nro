import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterPersistenceService, CharacterRuntimeSnapshot } from '../character';
import { PersistenceService, retryDelayMs } from './persistence.service';
import { FLUSH_CONCURRENCY, PERSIST_CONCURRENCY } from './world.constants';

type Outcome = 'saved' | 'gone';

interface Call {
  snap: CharacterRuntimeSnapshot;
  resolve(o: Outcome): void;
  reject(err: Error): void;
}

/** Writer giả: mỗi lệnh ghi treo tới khi test resolve/reject. */
class FakeWriter {
  readonly calls: Call[] = [];

  saveRuntimeState(snap: CharacterRuntimeSnapshot): Promise<Outcome> {
    return new Promise<Outcome>((resolve, reject) => this.calls.push({ snap, resolve, reject }));
  }

  last(): Call {
    const c = this.calls.at(-1);
    if (c === undefined) throw new Error('chưa có lệnh ghi');
    return c;
  }
}

function snap(characterId: string, posX = 0): CharacterRuntimeSnapshot {
  return {
    characterId,
    mapId: 'dawn_village',
    posX,
    posY: 512,
    facing: 'RIGHT',
    hp: 1,
    ki: 1,
    level: 1,
    exp: 0n,
    power: 0n,
    potential: 0n,
    hpPoints: 0,
    kiPoints: 0,
    atkPoints: 0,
    defPoints: 0,
    playTimeSec: 0,
  };
}

const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

describe('PersistenceService (ARCHITECTURE.md mục 8.5, 11.3)', () => {
  let writer: FakeWriter;
  let service: PersistenceService;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // jitter × 1.0
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    writer = new FakeWriter();
    service = new PersistenceService(writer as unknown as CharacterPersistenceService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('enqueue trả về ngay, lệnh ghi bắt đầu ở microtask; single-flight, bản mới nhất thắng', async () => {
    service.enqueue(snap('a', 1));
    expect(writer.calls).toHaveLength(0);
    await settle();
    expect(writer.calls.map((c) => c.snap.posX)).toEqual([1]);
    service.enqueue(snap('a', 2));
    service.enqueue(snap('a', 3));
    await settle();
    expect(writer.calls).toHaveLength(1);
    expect(service.hasPending('a')).toBe(true);
    writer.last().resolve('saved');
    await settle();
    expect(writer.calls.map((c) => c.snap.posX)).toEqual([1, 3]);
    writer.last().resolve('saved');
    await settle();
    expect(service.hasPending('a')).toBe(false);
    expect(service.pendingCount).toBe(0);
  });

  it(`tối đa ${PERSIST_CONCURRENCY} lệnh ghi song song`, async () => {
    for (let i = 0; i < 6; i++) service.enqueue(snap(`c${i}`));
    await settle();
    expect(writer.calls).toHaveLength(PERSIST_CONCURRENCY);
    expect(service.pendingCount).toBe(6);
    writer.calls[0]?.resolve('saved');
    await settle();
    expect(writer.calls).toHaveLength(PERSIST_CONCURRENCY + 1);
    expect(writer.last().snap.characterId).toBe('c4');
  });

  it('ghi lỗi: log save_failed, thử lại sau 1 s, 2 s (backoff), thành công thì đặt lại', async () => {
    service.enqueue(snap('a', 1));
    await settle();
    writer.last().reject(new Error('db down'));
    await settle();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'persistence.save_failed', characterId: 'a', attempt: 1, error: 'db down' }),
    );
    expect(service.hasPending('a')).toBe(true);
    await vi.advanceTimersByTimeAsync(999);
    expect(writer.calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(writer.calls).toHaveLength(2);
    service.enqueue(snap('a', 5)); // bản mới trong lúc ghi lại: chỉ giữ bản mới nhất
    writer.last().reject(new Error('db down'));
    await settle();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(writer.calls).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(writer.calls).toHaveLength(3);
    expect(writer.last().snap.posX).toBe(5);
    writer.last().resolve('saved');
    await settle();
    expect(service.hasPending('a')).toBe(false);
  });

  it('độ trễ thử lại: 1 s × 2^n, trần 30 s, jitter ±20 %', () => {
    expect(retryDelayMs(1, 0.5)).toBe(1_000);
    expect(retryDelayMs(2, 0.5)).toBe(2_000);
    expect(retryDelayMs(3, 0.5)).toBe(4_000);
    expect(retryDelayMs(10, 0.5)).toBe(30_000);
    expect(retryDelayMs(1, 0)).toBe(800);
    expect(retryDelayMs(1, 0.999_999)).toBe(1_200);
  });

  it("saveNow: 'saved' khi lệnh ghi chứa bản đó xong", async () => {
    const p = service.saveNow(snap('a', 1));
    await settle();
    writer.last().resolve('saved');
    await expect(p).resolves.toBe('saved');
  });

  it('saveNow: đang ghi bản cũ thì chờ lệnh ghi kế tiếp chứa bản mới', async () => {
    service.enqueue(snap('a', 1));
    await settle();
    const p = service.saveNow(snap('a', 2));
    let done: string | null = null;
    void p.then((o) => (done = o));
    writer.last().resolve('saved');
    await settle();
    expect(done).toBeNull();
    expect(writer.last().snap.posX).toBe(2);
    writer.last().resolve('saved');
    await settle();
    expect(done).toBe('saved');
  });

  it("saveNow: 'failed' ở lần lỗi đầu, vẫn tiếp tục thử lại; gọi khi đang chờ backoff thì ghi ngay", async () => {
    const p = service.saveNow(snap('a', 1));
    await settle();
    writer.last().reject(new Error('timeout'));
    await expect(p).resolves.toBe('failed');
    const p2 = service.saveNow(snap('a', 2));
    await settle();
    expect(writer.calls).toHaveLength(2);
    writer.last().resolve('saved');
    await expect(p2).resolves.toBe('saved');
  });

  it("'gone': saveNow trả 'gone', listener onGone nhận characterId, bản chờ bị bỏ", async () => {
    const gone = vi.fn();
    service.onGone(gone);
    const p = service.saveNow(snap('a', 1));
    await settle();
    service.enqueue(snap('a', 2));
    writer.last().resolve('gone');
    await expect(p).resolves.toBe('gone');
    expect(gone).toHaveBeenCalledWith('a');
    await settle();
    expect(writer.calls).toHaveLength(1);
    expect(service.hasPending('a')).toBe(false);
  });

  it('whenIdle: true ngay khi không có gì chờ; true khi ghi xong; false khi quá hạn', async () => {
    await expect(service.whenIdle('x', 10)).resolves.toBe(true);
    service.enqueue(snap('a'));
    const idle = service.whenIdle('a', 5_000);
    await settle();
    writer.last().resolve('saved');
    await expect(idle).resolves.toBe(true);
    service.enqueue(snap('b'));
    const timedOut = service.whenIdle('b', 5_000);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(timedOut).resolves.toBe(false);
  });

  it(`flushAll: bỏ backoff, ${FLUSH_CONCURRENCY} lệnh song song, trả bản chưa ghi được khi quá hạn`, async () => {
    for (let i = 0; i < 12; i++) service.enqueue(snap(`c${i}`, i));
    await settle();
    for (const c of [...writer.calls]) c.reject(new Error('down'));
    await settle();
    expect(service.pendingCount).toBe(12);
    const flushed = service.flushAll(3_000);
    await settle();
    expect(writer.calls).toHaveLength(PERSIST_CONCURRENCY + FLUSH_CONCURRENCY);
    const started = writer.calls.slice(PERSIST_CONCURRENCY);
    for (const c of started) c.resolve('saved');
    await settle();
    expect(writer.calls).toHaveLength(PERSIST_CONCURRENCY + 12);
    for (const c of writer.calls.slice(PERSIST_CONCURRENCY + FLUSH_CONCURRENCY)) c.reject(new Error('down'));
    await vi.advanceTimersByTimeAsync(3_000);
    const unsaved = await flushed;
    const savedIds = new Set(started.map((c) => c.snap.characterId));
    expect(unsaved).toHaveLength(2);
    for (const s of unsaved) expect(savedIds.has(s.characterId)).toBe(false);
  });
});

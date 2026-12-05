import { createPlayerState, type PlayerPhysicsState } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { InputHistory, MAX_PENDING_INPUTS } from './input-history';

const at = (x: number): PlayerPhysicsState => createPlayerState(x, 0);

function filled(count: number, from = 1): InputHistory {
  const h = new InputHistory();
  for (let seq = from; seq < from + count; seq++) h.push(seq, seq % 16, at(seq));
  return h;
}

describe('InputHistory', () => {
  it('pending theo thứ tự gửi; dropThrough bỏ seq ≤ ack nhưng giữ trạng thái tại ack', () => {
    const h = filled(5);
    expect([...h.pending()].map((p) => p.seq)).toEqual([1, 2, 3, 4, 5]);
    h.dropThrough(3);
    expect(h.size).toBe(2);
    expect([...h.pending()].map((p) => [p.seq, p.buttons])).toEqual([
      [4, 4],
      [5, 5],
    ]);
    expect(h.stateAt(3)?.x).toBe(3);
    expect(h.stateAt(5)?.x).toBe(5);
    expect(h.stateAt(2)).toBeUndefined();
    h.dropThrough(3); // cùng ack lần nữa: vẫn còn gốc
    expect(h.stateAt(3)?.x).toBe(3);
    h.dropThrough(5);
    expect(h.size).toBe(0);
    expect(h.stateAt(5)?.x).toBe(5);
    expect(h.stateAt(3)).toBeUndefined();
  });

  it('ack 0 hoặc ack chưa có trong lịch sử → undefined (dùng trạng thái lúc vào map)', () => {
    const h = filled(3);
    h.dropThrough(0);
    expect(h.size).toBe(3);
    expect(h.stateAt(0)).toBeUndefined();
  });

  it('replay ghi đè trạng thái của từng input còn chờ và trả trạng thái cuối', () => {
    const h = filled(4);
    h.dropThrough(1);
    const seen: number[] = [];
    const last = h.replay(at(100), (s, buttons) => {
      seen.push(buttons);
      return createPlayerState(s.x + 10, 0);
    });
    expect(seen).toEqual([2, 3, 4]);
    expect(last.x).toBe(130);
    expect(h.stateAt(2)?.x).toBe(110);
    expect(h.stateAt(4)?.x).toBe(130);
    expect(h.stateAt(1)?.x).toBe(1); // gốc ack không bị replay ghi đè
  });

  it(`vòng đệm ${MAX_PENDING_INPUTS}: đầy thì bỏ input cũ nhất, không cấp phát thêm`, () => {
    const h = filled(MAX_PENDING_INPUTS + 10);
    expect(h.size).toBe(MAX_PENDING_INPUTS);
    const seqs = [...h.pending()].map((p) => p.seq);
    expect(seqs[0]).toBe(11);
    expect(seqs.at(-1)).toBe(MAX_PENDING_INPUTS + 10);
    expect(h.stateAt(5)).toBeUndefined();
    h.dropThrough(MAX_PENDING_INPUTS);
    expect(h.size).toBe(10);
    h.push(MAX_PENDING_INPUTS + 11, 0, at(0));
    expect(h.size).toBe(11);
  });

  it('clear() xoá cả input chờ lẫn gốc ack', () => {
    const h = filled(3);
    h.dropThrough(2);
    h.clear();
    expect(h.size).toBe(0);
    expect(h.stateAt(2)).toBeUndefined();
    expect([...h.pending()]).toEqual([]);
  });
});

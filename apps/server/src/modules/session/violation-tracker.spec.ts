// PROTOCOL.md mục 3.5, D-08, A-202: 10 vi phạm trong 10 s → kick; gộp RATE_LIMITED/INPUT_OVER_BUDGET theo cặp
// (event, mã) mỗi 1000 ms; `suppressed` ghi ở dòng được tính kế tiếp.
import { describe, expect, it } from 'vitest';
import { ViolationTracker } from './violation-tracker';

const opts = { kickCount: 10, windowMs: 10_000, mergeMs: 1_000 };

describe('ViolationTracker', () => {
  it('đủ 10 vi phạm trong 10 s thì kick đúng một lần', () => {
    const t = new ViolationTracker(opts);
    const kicks: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const o = t.record('UNKNOWN_EVENT', 'x', i * 100);
      expect(o.counted).toBe(true);
      if (o.kick) kicks.push(i);
    }
    expect(kicks).toEqual([9]);
  });

  it('vi phạm cũ hơn cửa sổ không còn được tính', () => {
    const t = new ViolationTracker(opts);
    for (let i = 0; i < 9; i += 1) t.record('SEQ_INVALID', 'move:input', i * 1_000);
    const o = t.record('SEQ_INVALID', 'move:input', 10_500); // lần đầu (t=0) đã ra khỏi cửa sổ
    expect(o.kick).toBe(false);
    expect(o.total).toBe(9);
  });

  it('RATE_LIMITED của cùng event chỉ tính 1 lần mỗi 1000 ms; suppressed ở dòng kế tiếp rồi đặt lại', () => {
    const t = new ViolationTracker(opts);
    expect(t.record('RATE_LIMITED', 'move:input', 0)).toMatchObject({ counted: true, suppressed: 0, total: 1 });
    for (let i = 1; i <= 5; i += 1) {
      expect(t.record('RATE_LIMITED', 'move:input', i * 100)).toMatchObject({ counted: false, suppressed: i });
    }
    expect(t.record('RATE_LIMITED', 'move:input', 1_000)).toMatchObject({ counted: true, suppressed: 5, total: 2 });
    expect(t.record('RATE_LIMITED', 'move:input', 2_000)).toMatchObject({ counted: true, suppressed: 0, total: 3 });
  });

  it('gộp riêng từng cặp (event, mã): khác event hoặc khác mã đều được tính trong cùng 1000 ms', () => {
    const t = new ViolationTracker(opts);
    expect(t.record('RATE_LIMITED', 'move:input', 0).counted).toBe(true);
    expect(t.record('RATE_LIMITED', 'time:ping', 10).counted).toBe(true);
    expect(t.record('INPUT_OVER_BUDGET', 'move:input', 20).counted).toBe(true);
    expect(t.record('INPUT_OVER_BUDGET', 'move:input', 30).counted).toBe(false);
    expect(t.counts(30)).toEqual({ RATE_LIMITED: 2, INPUT_OVER_BUDGET: 1 });
  });

  it('mã không gộp tính mọi lần', () => {
    const t = new ViolationTracker(opts);
    for (let i = 0; i < 3; i += 1) expect(t.record('INVALID_PAYLOAD', 'move:input', i).counted).toBe(true);
    expect(t.counts(3)).toEqual({ INVALID_PAYLOAD: 3 });
  });

  it('flood 1000 RATE_LIMITED/s: tối đa 1 lần tính mỗi giây, kick ở giây thứ 10', () => {
    const t = new ViolationTracker(opts);
    let counted = 0;
    let kickAt = -1;
    for (let ms = 0; ms < 12_000; ms += 1) {
      const o = t.record('RATE_LIMITED', 'move:input', ms);
      if (o.counted) counted += 1;
      if (o.kick) kickAt = ms;
    }
    expect(counted).toBe(12);
    expect(kickAt).toBe(9_000);
  });
});

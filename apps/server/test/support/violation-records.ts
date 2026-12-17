// Đọc thẳng các lần ViolationTracker.record được gọi, theo đúng mốc `nowMs` server dùng để gộp và đếm vi phạm
// (PROTOCOL.md mục 3.5). Với INPUT_OVER_BUDGET mốc đó là giờ của tick phát hiện, còn dòng log `protocol_violation` được
// ghi lúc callback hoãn chạy cuối tick, nên khoảng cách giữa hai dòng log không phải khoảng cách server dùng để gộp.
import { vi } from 'vitest';
import { ViolationTracker } from '../../src/modules/session/violation-tracker';

export interface ViolationRecords {
  /** Mốc (ms GAME_CLOCK) các lần mã `code` được tính, ở bộ đếm của phiên đã bị kick (lần `record` trả `kick`). */
  countedAtOfKicked(code: string): number[];
  /** Số lần mã `code` được tính ở phiên bị kick và khoảng cách nhỏ nhất giữa hai lần liền nhau (Infinity khi < 2 lần). */
  spacingOfKicked(code: string): { count: number; minGapMs: number };
}

/** Gắn spy vào `ViolationTracker.prototype.record` (gỡ bằng `vi.restoreAllMocks()`). */
export function spyViolationRecords(): ViolationRecords {
  const spy = vi.spyOn(ViolationTracker.prototype, 'record');
  const countedAtOfKicked = (code: string): number[] => {
    const { calls, results, contexts } = spy.mock;
    const kicked: unknown = contexts[results.findIndex((r) => r.type === 'return' && r.value.kick)];
    if (kicked === undefined) return [];
    return calls.flatMap(([c, , nowMs], i) => {
      const r = results[i];
      return contexts[i] === kicked && c === code && r?.type === 'return' && r.value.counted ? [nowMs] : [];
    });
  };
  return {
    countedAtOfKicked,
    spacingOfKicked: (code) => {
      const at = countedAtOfKicked(code);
      const gaps = at.slice(1).map((t, i) => t - (at[i] ?? t));
      return { count: at.length, minGapMs: Math.min(Infinity, ...gaps) };
    },
  };
}

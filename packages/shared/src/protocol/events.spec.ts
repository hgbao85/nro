import { describe, expect, it } from 'vitest';
import { C2S, C2S_EVENTS, isC2SEventName, S2C } from './events';

describe('tên event (PROTOCOL.md mục 5.1, 5.2)', () => {
  it('4 event C→S, allowlist khớp', () => {
    expect(Object.values(C2S).sort()).toEqual(['chat:send', 'map:ready', 'move:input', 'time:ping']);
    expect([...C2S_EVENTS].sort()).toEqual(Object.values(C2S).sort());
    expect(isC2SEventName('move:input')).toBe(true);
    expect(isC2SEventName('player:teleport')).toBe(false);
    expect(isC2SEventName('__proto__')).toBe(false);
  });

  it('12 event S→C, ngoại lệ có chủ đích là kicked và error', () => {
    const names = Object.values(S2C);
    expect(names).toHaveLength(12);
    expect(names).toContain('kicked');
    expect(names).toContain('error');
    for (const n of names.filter((x) => x !== 'kicked' && x !== 'error')) expect(n).toMatch(/^[a-z]+:[a-z]+$/);
  });
});

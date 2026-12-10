import { describe, expect, it } from 'vitest';
import { ShutdownGate } from './shutdown-gate';

describe('ShutdownGate', () => {
  it('mở lúc đầu; close() trả true đúng một lần và closing bật', () => {
    const gate = new ShutdownGate();
    expect(gate.closing).toBe(false);
    expect(gate.closedAt).toBeNull();
    expect(gate.close(1_000)).toBe(true);
    expect(gate.closing).toBe(true);
    expect(gate.closedAt).toBe(1_000);
    expect(gate.close(2_000)).toBe(false);
    expect(gate.closedAt).toBe(1_000);
  });
});

import { describe, expect, it } from 'vitest';
import { COARSE_POINTER_QUERY, resolveTouchMode } from './control-mode';

describe('resolveTouchMode', () => {
  it("'auto' theo (pointer: coarse); 'mobile' luôn cảm ứng; 'pc' không bao giờ", () => {
    expect(COARSE_POINTER_QUERY).toBe('(pointer: coarse)');
    expect(resolveTouchMode('auto', true)).toBe(true);
    expect(resolveTouchMode('auto', false)).toBe(false);
    expect(resolveTouchMode('mobile', false)).toBe(true);
    expect(resolveTouchMode('mobile', true)).toBe(true);
    expect(resolveTouchMode('pc', true)).toBe(false);
    expect(resolveTouchMode('pc', false)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { fnv1a32 } from './fnv1a32';

describe('fnv1a32', () => {
  it('khớp vector chuẩn của FNV-1a 32 bit', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(fnv1a32('foobar')).toBe(0xbf9cf968);
  });

  it('luôn là số nguyên không dấu 32 bit và tất định', () => {
    const id = '5b0c6f9e-2d7a-4c1e-9f3b-8a2d4e6f1c3b';
    const h = fnv1a32(id);
    expect(Number.isInteger(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThanOrEqual(0xffffffff);
    expect(fnv1a32(id)).toBe(h);
  });

  it('băm theo byte UTF-8 (chuỗi có dấu khác chuỗi không dấu)', () => {
    expect(fnv1a32('ă')).not.toBe(fnv1a32('a'));
  });

  it('rải đều slot autosave: 1000 id ngẫu nhiên phủ phần lớn 200 slot', () => {
    const slots = new Set<number>();
    for (let i = 0; i < 1000; i++)
      slots.add(fnv1a32(`00000000-0000-4000-8000-${i.toString().padStart(12, '0')}`) % 200);
    expect(slots.size).toBeGreaterThan(180);
  });
});

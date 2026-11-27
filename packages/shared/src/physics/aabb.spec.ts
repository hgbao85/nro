import { describe, expect, it } from 'vitest';
import { aabbFromRect, aabbOverlaps, playerAabb } from './aabb';

describe('playerAabb', () => {
  it('hitbox 20×44, gốc ở giữa đáy chân', () => {
    expect(playerAabb(100, 200)).toEqual({ left: 90, top: 156, right: 110, bottom: 200 });
  });
});

describe('aabbFromRect', () => {
  it('đổi hình chữ nhật Tiled (góc trên trái + kích thước) thành cạnh', () => {
    expect(aabbFromRect(10, 20, 30, 40)).toEqual({ left: 10, top: 20, right: 40, bottom: 60 });
  });
});

describe('aabbOverlaps', () => {
  const box = aabbFromRect(0, 0, 32, 32);

  it('chồng nhau khi có diện tích giao', () => {
    expect(aabbOverlaps(box, aabbFromRect(31, 31, 10, 10))).toBe(true);
    expect(aabbOverlaps(box, aabbFromRect(8, 8, 4, 4))).toBe(true);
    expect(aabbOverlaps(aabbFromRect(-5, -5, 50, 50), box)).toBe(true);
  });

  it('chỉ chạm cạnh hoặc tách rời thì không chồng', () => {
    expect(aabbOverlaps(box, aabbFromRect(32, 0, 10, 10))).toBe(false);
    expect(aabbOverlaps(box, aabbFromRect(0, 32, 10, 10))).toBe(false);
    expect(aabbOverlaps(box, aabbFromRect(-10, 0, 10, 10))).toBe(false);
    expect(aabbOverlaps(box, aabbFromRect(0, -10, 10, 10))).toBe(false);
    expect(aabbOverlaps(box, aabbFromRect(100, 100, 10, 10))).toBe(false);
  });

  it('hitbox người chơi đứng trên tile không chồng lên tile đó', () => {
    expect(aabbOverlaps(playerAabb(16, 64), aabbFromRect(0, 64, 32, 32))).toBe(false);
    expect(aabbOverlaps(playerAabb(16, 64.01), aabbFromRect(0, 64, 32, 32))).toBe(true);
  });
});

import { INPUT_BUCKET_CAPACITY, INPUT_MAX_PER_SEC } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { createTokenBucket, msUntilToken, takeToken } from './token-bucket';

const CAP = INPUT_BUCKET_CAPACITY; // 60
const RATE = INPUT_MAX_PER_SEC; // 30/s

describe('token bucket (PROTOCOL.md mục 7.2 lớp 1)', () => {
  it('đầy khi tạo: 60 token liền rồi hết', () => {
    const b = createTokenBucket(CAP, 1_000);
    let taken = 0;
    while (takeToken(b, CAP, RATE, 1_000)) taken += 1;
    expect(taken).toBe(60);
    expect(takeToken(b, CAP, RATE, 1_000)).toBe(false);
  });

  it('nạp 30 token/giây, không vượt sức chứa', () => {
    const b = createTokenBucket(CAP, 0);
    while (takeToken(b, CAP, RATE, 0));
    let taken = 0;
    while (takeToken(b, CAP, RATE, 1_000)) taken += 1;
    expect(taken).toBe(30);
    // Để lâu cũng chỉ đầy tới 60.
    let later = 0;
    while (takeToken(b, CAP, RATE, 100_000)) later += 1;
    expect(later).toBe(60);
  });

  it('flood 1000 gói/s trong 10 s chỉ lọt ≈ 60 + 30 × 10', () => {
    const b = createTokenBucket(CAP, 0);
    let ok = 0;
    for (let t = 0; t < 10_000; t += 1) if (takeToken(b, CAP, RATE, t)) ok += 1;
    expect(ok).toBeGreaterThanOrEqual(358);
    expect(ok).toBeLessThanOrEqual(361);
  });

  it('đồng hồ lùi không làm hỏng bucket', () => {
    const b = createTokenBucket(2, 500);
    expect(takeToken(b, 2, 1, 400)).toBe(true);
    expect(b.updatedAt).toBe(500);
    expect(b.tokens).toBe(1);
  });

  it('msUntilToken: 0 khi còn token, làm tròn lên và ≥ 1 khi rỗng', () => {
    const b = createTokenBucket(1, 0);
    expect(msUntilToken(b, RATE)).toBe(0);
    expect(takeToken(b, 1, RATE, 0)).toBe(true);
    expect(msUntilToken(b, RATE)).toBe(34); // 1000 / 30 = 33.3 → 34
    b.tokens = 0.9999;
    expect(msUntilToken(b, RATE)).toBe(1);
    expect(msUntilToken(createTokenBucket(0, 0), 2)).toBe(500);
  });
});

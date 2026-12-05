import { describe, expect, it } from 'vitest';
import { FpsMeter } from './fps-meter';

describe('FpsMeter', () => {
  it('trả 0 tới khi đủ một cửa sổ 1 s, rồi đúng số khung/giây', () => {
    const m = new FpsMeter();
    expect(m.frame(0)).toBe(0);
    for (let i = 1; i < 50; i += 1) expect(m.frame(i * 20)).toBe(0); // 50 khung/s, cửa sổ chưa đủ 1 s
    expect(m.frame(1_000)).toBe(50);
  });

  it('khung thưa (25 fps) cho 25; cửa sổ sau đo lại từ đầu', () => {
    const m = new FpsMeter();
    m.frame(5_000);
    let v = 0;
    for (let i = 1; i <= 25; i += 1) v = m.frame(5_000 + i * 40);
    expect(v).toBe(25);
    for (let i = 1; i <= 10; i += 1) v = m.frame(6_000 + i * 100);
    expect(v).toBe(10);
  });
});

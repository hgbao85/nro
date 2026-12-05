// Hàm định dạng thuần của HUD (C10.2, C10.3, C10.4): tỉ lệ thanh, phần trăm EXP (D-37), basis point, nhóm chữ số
// BigInt, ping "— ms" trước pong đầu (A-229), tên map theo `vi.maps` (A-221), kích thước và vị trí mini-map.
import { describe, expect, it } from 'vitest';
import { vi } from '../../i18n/vi';
import {
  barRatio,
  bpPercent,
  clampRatio,
  expBarView,
  groupDigits,
  mapTitle,
  minimapHeight,
  minimapPercent,
  parseBigIntOr,
  percentText,
  pingView,
  ratioAttr,
  ratioWidth,
} from './hud-format';

describe('tỉ lệ thanh', () => {
  it('barRatio = value / max, kẹp 0..1; max ≤ 0 hoặc NaN → 0', () => {
    expect(barRatio(150, 200)).toBe(0.75);
    expect(barRatio(250, 200)).toBe(1);
    expect(barRatio(-5, 200)).toBe(0);
    expect(barRatio(5, 0)).toBe(0);
    expect(clampRatio(Number.NaN)).toBe(0);
    expect(clampRatio(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('ratioWidth theo phần trăm, ratioAttr đúng 6 chữ số thập phân', () => {
    expect(ratioWidth(0.25)).toBe('25%');
    expect(ratioWidth(2)).toBe('100%');
    expect(ratioAttr(0.25)).toBe('0.250000');
    expect(ratioAttr(1)).toBe('1.000000');
    expect(ratioAttr(0.1234567)).toBe('0.123457');
  });

  it('percentText làm tròn xuống 0,1 % (không hiện 100 khi chưa đầy), dấu phẩy thập phân', () => {
    expect(percentText(0)).toBe('0');
    expect(percentText(0.25)).toBe('25');
    expect(percentText(0.29)).toBe('29');
    expect(percentText(0.4567)).toBe('45,6');
    expect(percentText(0.999999)).toBe('99,9');
    expect(percentText(1)).toBe('100');
  });
});

describe('thanh EXP (PROTOCOL.md mục 5.13, D-37)', () => {
  it.each([
    [1, '0', '100', 0, '0'],
    [1, '99', '100', 0.99, '99'],
    [2, '100', '300', 0, '0'],
    [2, '150', '300', 0.25, '25'],
    [3, '300', '600', 0, '0'],
    [100, '495000', '495000', 1, '100'],
    [100, '9999999999999999999999', '9999999999999999999999', 1, '100'],
  ] as const)('cấp %i, exp %s / %s → %f', (level, exp, expToNext, ratio, percent) => {
    expect(expBarView({ level, exp, expToNext })).toEqual({ ratio, percent });
  });

  it('chuỗi BigInt hỏng không ném lỗi', () => {
    expect(parseBigIntOr('12', 0n)).toBe(12n);
    expect(parseBigIntOr('1.5', 7n)).toBe(7n);
    expect(parseBigIntOr('', 7n)).toBe(7n);
    expect(() => expBarView({ level: 2, exp: 'abc', expToNext: 'xyz' })).not.toThrow();
  });
});

describe('định dạng chỉ số', () => {
  it('bpPercent: basis point → phần trăm kiểu Việt', () => {
    expect(bpPercent(300)).toBe('3%');
    expect(bpPercent(250)).toBe('2,5%');
    expect(bpPercent(0)).toBe('0%');
  });

  it('groupDigits nhóm 3 chữ số bằng dấu chấm, giữ nguyên chuỗi không phải số nguyên', () => {
    expect(groupDigits('0')).toBe('0');
    expect(groupDigits('999')).toBe('999');
    expect(groupDigits('1234567')).toBe('1.234.567');
    expect(groupDigits('9007199254740993')).toBe('9.007.199.254.740.993');
    expect(groupDigits('-1234')).toBe('-1.234');
    expect(groupDigits('n/a')).toBe('n/a');
  });

  it('pingView: "— ms" và data-value rỗng trước pong đầu; sau đó đúng pingMs', () => {
    expect(pingView(null)).toEqual({ text: vi.hud.pingUnknown, value: '' });
    expect(pingView(42)).toEqual({ text: '42 ms', value: '42' });
    expect(pingView(42.6)).toEqual({ text: '43 ms', value: '42.6' });
  });

  it('mapTitle lấy vi.maps theo mapId; mã lạ hiện nguyên mã', () => {
    expect(mapTitle('dawn_village')).toBe(vi.maps.dawn_village);
    expect(mapTitle('windy_meadow')).toBe(vi.maps.windy_meadow);
    expect(mapTitle('future_map')).toBe('future_map');
  });
});

describe('mini-map', () => {
  it('chiều cao = 176 × mapH / mapW, tối thiểu 24', () => {
    expect(minimapHeight(3840, 640)).toBe(29);
    expect(minimapHeight(4480, 768)).toBe(30);
    expect(minimapHeight(100_000, 640)).toBe(24);
    expect(minimapHeight(0, 640)).toBe(24);
    expect(minimapHeight(Number.NaN, 640)).toBe(24);
  });

  it('vị trí điểm theo phần trăm, kẹp trong khung', () => {
    expect(minimapPercent(1920, 3840)).toBe('50%');
    expect(minimapPercent(-10, 3840)).toBe('0%');
    expect(minimapPercent(5000, 3840)).toBe('100%');
    expect(minimapPercent(10, 0)).toBe('0%');
  });
});

// A-194: so phiên bản x.y.z theo phần số, hậu tố `-…` bị bỏ qua, sai dạng không chặn.
import { describe, expect, it } from 'vitest';
import { HandshakeVersionSchema } from './schemas';
import { compareVersions, isVersionBelow, parseVersionCore } from './version';

describe('parseVersionCore', () => {
  it('tách ba phần số, bỏ khoảng trắng hai đầu và hậu tố', () => {
    expect(parseVersionCore('0.1.0')).toEqual([0, 1, 0]);
    expect(parseVersionCore(' 1.20.300 ')).toEqual([1, 20, 300]);
    expect(parseVersionCore('2.0.1-beta.3')).toEqual([2, 0, 1]);
  });

  it.each(['1.0', '1', '', 'v1.0.0', '1.0.0-', '1.0.0+build', 'a.b.c', '1.0.0.0', '-1.0.0', '1.0.0-beta_x'])(
    'sai dạng "%s" → null',
    (v) => {
      expect(parseVersionCore(v)).toBeNull();
    },
  );

  it('mọi chuỗi HandshakeVersionSchema nhận đều tách được', () => {
    for (const v of ['0.1.0', '999.999.9999', '1.2.3-rc.1', '0.0.1-A.b.9']) {
      expect(HandshakeVersionSchema.safeParse({ protocolVersion: 1, clientVersion: v }).success).toBe(true);
      expect(parseVersionCore(v)).not.toBeNull();
    }
  });
});

describe('compareVersions', () => {
  it('so theo từng phần số, không theo chuỗi', () => {
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.9.0', '0.10.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0', '0.99.99')).toBeGreaterThan(0);
    expect(compareVersions('0.1.10', '0.1.9')).toBeGreaterThan(0);
  });

  it('hậu tố bị bỏ qua khi so', () => {
    expect(compareVersions('0.2.0-beta', '0.2.0')).toBe(0);
    expect(compareVersions('0.2.0', '0.2.0-rc.1')).toBe(0);
  });

  it('một trong hai sai dạng → null', () => {
    expect(compareVersions('1.0', '1.0.0')).toBeNull();
    expect(compareVersions('1.0.0', 'abc')).toBeNull();
  });
});

describe('isVersionBelow', () => {
  it('true chỉ khi thấp hơn hẳn', () => {
    expect(isVersionBelow('0.0.9', '0.1.0')).toBe(true);
    expect(isVersionBelow('0.1.0', '0.1.0')).toBe(false);
    expect(isVersionBelow('0.2.0', '0.1.0')).toBe(false);
    expect(isVersionBelow('0.1.0-dev', '0.1.0')).toBe(false);
  });

  it('sai dạng → false (không chặn)', () => {
    expect(isVersionBelow('abc', '0.1.0')).toBe(false);
    expect(isVersionBelow('0.1.0', '')).toBe(false);
  });
});

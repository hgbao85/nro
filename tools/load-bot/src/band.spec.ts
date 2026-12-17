import { describe, expect, it } from 'vitest';
import { BAND_EDGE_MARGIN_PX, BAND_PORTAL_MARGIN_PX, bandMid, computeBand, insideBand, loadMapRegistry } from './band';

const registry = loadMapRegistry();
const dawn = registry.get('dawn_village');
const meadow = registry.get('windy_meadow');

describe('computeBand', () => {
  it('dawn_village, spread 600 → [100, 700] quanh spawn default x = 400 (lệnh NT1-38)', () => {
    const band = computeBand(dawn, 600);
    expect(band).toMatchObject({ mapId: 'dawn_village', center: 400, min: 100, max: 700, clamped: false });
    expect(band.spawn).toEqual({ x: 400, y: 512 });
    expect(bandMid(band)).toBe(400);
  });

  it('windy_meadow: dải dời sang phải để cách portal x 0–64 ít nhất 96 px', () => {
    const band = computeBand(meadow, 600);
    const portal = meadow.portals[0];
    expect(portal).toBeDefined();
    expect(band.min).toBe((portal?.x ?? 0) + (portal?.width ?? 0) + BAND_PORTAL_MARGIN_PX);
    expect(band.max - band.min).toBe(600);
    expect(band.clamped).toBe(false);
  });

  it('spread 0 → dải một điểm ở spawn', () => {
    expect(computeBand(dawn, 0)).toMatchObject({ min: 400, max: 400 });
  });

  it('spread lớn hơn khoảng trống → cắt còn khoảng trống giữa mép map và portal', () => {
    const band = computeBand(dawn, 10_000);
    const portal = dawn.portals[0];
    expect(band.min).toBe(BAND_EDGE_MARGIN_PX);
    expect(band.max).toBe((portal?.x ?? 0) - BAND_PORTAL_MARGIN_PX);
    expect(band.clamped).toBe(true);
  });

  it('insideBand tính cả hai đầu', () => {
    const band = computeBand(dawn, 600);
    expect(insideBand(band, 100)).toBe(true);
    expect(insideBand(band, 700)).toBe(true);
    expect(insideBand(band, 99.5)).toBe(false);
    expect(insideBand(band, 700.5)).toBe(false);
  });
});

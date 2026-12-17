import { Buttons } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { STALL_STEPS } from './behaviour';
import { computeBand, loadMapRegistry } from './band';
import { initialTravel, travelGoalX, travelStep, type TravelState } from './travel';

const registry = loadMapRegistry();
const dawn = registry.get('dawn_village');
const meadow = registry.get('windy_meadow');
const band = computeBand(dawn, 600);

describe('travel', () => {
  it('ở map khác → hướng tới portal dẫn về map đích', () => {
    const portal = meadow.portals.find((p) => p.targetMap === 'dawn_village');
    expect(travelGoalX({ map: meadow, targetMapId: 'dawn_village', band, x: 2000 })).toBe(
      (portal?.x ?? 0) + (portal?.width ?? 0) / 2,
    );
    const d = travelStep(initialTravel(), { map: meadow, targetMapId: 'dawn_village', band, x: 2000 });
    expect(d.kind).toBe('move');
    if (d.kind === 'move') expect(d.buttons & Buttons.LEFT).toBe(Buttons.LEFT);
  });

  it('đúng map, ngoài dải → về tâm dải; trong dải → tới nơi', () => {
    const far = travelStep(initialTravel(), { map: dawn, targetMapId: 'dawn_village', band, x: 3600 });
    expect(far.kind === 'move' && (far.buttons & Buttons.LEFT) !== 0).toBe(true);
    const left = travelStep(initialTravel(), { map: dawn, targetMapId: 'dawn_village', band, x: 40 });
    expect(left.kind === 'move' && (left.buttons & Buttons.RIGHT) !== 0).toBe(true);
    expect(travelStep(initialTravel(), { map: dawn, targetMapId: 'dawn_village', band, x: 400 }).kind).toBe('arrived');
  });

  it('kẹt → nhảy 2 bước liền rồi lại giữ hướng', () => {
    let state: TravelState = initialTravel();
    const jumps: boolean[] = [];
    for (let i = 0; i < STALL_STEPS + 3; i += 1) {
      const d = travelStep(state, { map: dawn, targetMapId: 'dawn_village', band, x: 3000 });
      if (d.kind !== 'move') throw new Error('phải di chuyển');
      state = d.state;
      jumps.push((d.buttons & Buttons.JUMP) !== 0);
    }
    const first = jumps.indexOf(true);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(STALL_STEPS);
    expect(jumps[first + 1]).toBe(true);
    expect(jumps[first + 2]).toBe(false);
  });

  it('không có portal dẫn về map đích → no-route', () => {
    const lonely = { ...meadow, portals: [] };
    expect(travelStep(initialTravel(), { map: lonely, targetMapId: 'dawn_village', band, x: 900 }).kind).toBe(
      'no-route',
    );
  });
});

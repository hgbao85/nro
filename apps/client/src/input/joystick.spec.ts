import { Buttons } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import {
  clampKnob,
  JOYSTICK_DEAD_ZONE,
  JOYSTICK_RADIUS_PX,
  JOYSTICK_WALK_THRESHOLD,
  joystickButtons,
} from './joystick';

const R = JOYSTICK_RADIUS_PX;

describe('joystickButtons (A-227)', () => {
  it('hằng số: bán kính 56, vùng chết 0,15, ngưỡng đi bộ 0,5', () => {
    expect([R, JOYSTICK_DEAD_ZONE, JOYSTICK_WALK_THRESHOLD]).toEqual([56, 0.15, 0.5]);
  });

  it('vùng chết: t < 0,15 → không di chuyển', () => {
    expect(joystickButtons(0)).toBe(0);
    expect(joystickButtons(0.14 * R)).toBe(0);
    expect(joystickButtons(-0.14 * R)).toBe(0);
    expect(joystickButtons(Number.NaN)).toBe(0);
  });

  it('0,15 ≤ t < 0,5 → đi bộ theo hướng', () => {
    expect(joystickButtons(0.15 * R)).toBe(Buttons.RIGHT | Buttons.WALK);
    expect(joystickButtons(0.3 * R)).toBe(Buttons.RIGHT | Buttons.WALK);
    expect(joystickButtons(-0.49 * R)).toBe(Buttons.LEFT | Buttons.WALK);
  });

  it('t ≥ 0,5 → chạy; kéo quá bán kính vẫn là chạy', () => {
    expect(joystickButtons(0.5 * R)).toBe(Buttons.RIGHT);
    expect(joystickButtons(0.8 * R)).toBe(Buttons.RIGHT);
    expect(joystickButtons(-3 * R)).toBe(Buttons.LEFT);
  });

  it('bán kính tuỳ chọn', () => {
    expect(joystickButtons(10, 100)).toBe(0);
    expect(joystickButtons(20, 100)).toBe(Buttons.RIGHT | Buttons.WALK);
    expect(joystickButtons(-60, 100)).toBe(Buttons.LEFT);
  });
});

describe('clampKnob', () => {
  it('trong bán kính giữ nguyên, ngoài bán kính kẹp về đường tròn cùng hướng', () => {
    expect(clampKnob(10, -20)).toEqual({ x: 10, y: -20 });
    expect(clampKnob(0, 0)).toEqual({ x: 0, y: 0 });
    const k = clampKnob(3 * R, 4 * R);
    expect(Math.hypot(k.x, k.y)).toBeCloseTo(R, 9);
    expect(k.x / k.y).toBeCloseTo(0.75, 9);
    expect(clampKnob(-200, 0, 50)).toEqual({ x: -50, y: 0 });
  });
});

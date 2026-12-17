import { Buttons, BUTTONS_PHASE1_MASK, RUN_SPEED, TICK_SEC, WALK_SPEED } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import {
  initialBehaviour,
  JUMP_HOLD_STEPS,
  pickAction,
  RUN_SHARE,
  STALL_STEPS,
  stepBehaviour,
  WALK_SHARE,
} from './behaviour';
import { createRng } from './rng';

const BAND = { min: 100, max: 700 };

/** Mô phỏng thô: chạy/đi bộ đổi x theo tốc độ GĐ1, không có va chạm. */
function simulate(seed: number, steps: number, startX = 400): { xs: number[]; buttons: number[] } {
  const rng = createRng(seed);
  let state = initialBehaviour();
  let x = startX;
  const xs: number[] = [];
  const buttons: number[] = [];
  for (let i = 0; i < steps; i += 1) {
    const r = stepBehaviour(state, x, BAND, rng);
    state = r.state;
    buttons.push(r.buttons);
    const speed = (r.buttons & Buttons.WALK) !== 0 ? WALK_SPEED : RUN_SPEED;
    if ((r.buttons & Buttons.RIGHT) !== 0) x += speed * TICK_SEC;
    if ((r.buttons & Buttons.LEFT) !== 0) x -= speed * TICK_SEC;
    xs.push(x);
  }
  return { xs, buttons };
}

describe('stepBehaviour', () => {
  it('chỉ dùng bit nút của GĐ1 và tất định theo seed', () => {
    const a = simulate(3, 4000);
    expect(a.buttons.every((b) => (b & ~BUTTONS_PHASE1_MASK) === 0)).toBe(true);
    expect(simulate(3, 4000)).toEqual(a);
    expect(simulate(4, 4000).buttons).not.toEqual(a.buttons);
  });

  it('ở lại trong dải (lệch tối đa một bước chạy)', () => {
    const { xs } = simulate(11, 6000);
    const step = RUN_SPEED * TICK_SEC;
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(BAND.min - step);
    expect(Math.max(...xs)).toBeLessThanOrEqual(BAND.max + step);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(400); // thật sự đi khắp dải
  });

  it('ngoài dải thì lái về dải', () => {
    const rng = createRng(1);
    expect(stepBehaviour(initialBehaviour(), 1500, BAND, rng).buttons & Buttons.LEFT).toBe(Buttons.LEFT);
    expect(stepBehaviour(initialBehaviour(), 10, BAND, rng).buttons & Buttons.RIGHT).toBe(Buttons.RIGHT);
  });

  it('có chạy, đi bộ, đứng yên và nhảy với tỉ lệ hợp lý', () => {
    const { buttons } = simulate(5, 20_000);
    const moving = buttons.filter((b) => (b & (Buttons.LEFT | Buttons.RIGHT)) !== 0);
    const idle = buttons.filter((b) => b === 0).length;
    const walking = moving.filter((b) => (b & Buttons.WALK) !== 0).length;
    const jumping = moving.filter((b) => (b & Buttons.JUMP) !== 0).length;
    expect(idle).toBeGreaterThan(0);
    expect(walking).toBeGreaterThan(0);
    expect(jumping / moving.length).toBeGreaterThan(0.02);
    expect(jumping / moving.length).toBeLessThan(0.12);
  });

  it('kẹt (x không đổi khi đang giữ hướng) → nhảy trong vòng STALL_STEPS bước', () => {
    const rng = createRng(9);
    let state = pickAction(initialBehaviour(), BAND, 400, rng);
    while (state.mode === 'idle') state = pickAction(state, BAND, 400, rng);
    let jumpedAt = -1;
    for (let i = 0; i < STALL_STEPS + JUMP_HOLD_STEPS + 2 && jumpedAt < 0; i += 1) {
      const r = stepBehaviour({ ...state, jumpStepsLeft: 0 }, 400, BAND, createRng(1000 + i));
      state = { ...r.state, jumpStepsLeft: 0 };
      if ((r.buttons & Buttons.JUMP) !== 0) jumpedAt = i;
    }
    expect(jumpedAt).toBeGreaterThanOrEqual(0);
    expect(jumpedAt).toBeLessThan(STALL_STEPS + 1);
  });
});

describe('pickAction', () => {
  it('tỉ lệ chạy / đi bộ / đứng yên gần 70 / 15 / 15', () => {
    const rng = createRng(21);
    const counts = { run: 0, walk: 0, idle: 0 };
    for (let i = 0; i < 20_000; i += 1) counts[pickAction(initialBehaviour(), BAND, 400, rng).mode] += 1;
    expect(counts.run / 20_000).toBeCloseTo(RUN_SHARE, 1);
    expect(counts.walk / 20_000).toBeCloseTo(WALK_SHARE, 1);
    expect(counts.idle / 20_000).toBeCloseTo(1 - RUN_SHARE - WALK_SHARE, 1);
  });

  it('đích luôn trong dải', () => {
    const rng = createRng(2);
    for (let i = 0; i < 2000; i += 1) {
      const s = pickAction(initialBehaviour(), BAND, rng.range(100, 700), rng);
      if (s.mode !== 'idle') expect(s.targetX >= BAND.min && s.targetX <= BAND.max).toBe(true);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { AnimId, Buttons, EntityFlags, TICK_SEC } from '../constants';
import { CollisionGrid } from './collision-grid';
import { deriveAnim, physicsFlags, stepPlayer, withServerKinematics } from './player-physics';
import { createPlayerState, round2, type PlayerPhysicsState } from './player-state';

const { LEFT, RIGHT, JUMP, WALK } = Buttons;
const EMPTY_ROW = '.'.repeat(20);
// 20×10 tile, mặt đất hàng 8 (y = 256), rộng 640 px.
const FLAT = CollisionGrid.fromAscii([...Array.from({ length: 8 }, () => EMPTY_ROW), '#'.repeat(20), '#'.repeat(20)]);
const GROUND = 256;
// 10×100 tile trống: rơi tự do.
const OPEN = CollisionGrid.fromAscii(Array.from({ length: 100 }, () => '.'.repeat(10)));
// Mặt đất chỉ ở cột 0..5 (mép phải x = 192), bên phải là vực.
const LEDGE = CollisionGrid.fromAscii([...Array.from({ length: 8 }, () => EMPTY_ROW), '######..............']);

type Input = number | ((i: number) => number);

function trace(s: PlayerPhysicsState, input: Input, n: number, grid = FLAT): PlayerPhysicsState[] {
  const out: PlayerPhysicsState[] = [];
  let cur = s;
  for (let i = 0; i < n; i++) {
    cur = stepPlayer(cur, typeof input === 'number' ? input : input(i), grid, TICK_SEC);
    out.push(cur);
  }
  return out;
}

function runTo(s: PlayerPhysicsState, input: Input, n: number, grid = FLAT): PlayerPhysicsState {
  return trace(s, input, n, grid).at(-1) ?? s;
}

function standing(x = 320, grid = FLAT): PlayerPhysicsState {
  return stepPlayer(createPlayerState(x, GROUND), 0, grid, TICK_SEC);
}

describe('trọng lực và rơi tối đa', () => {
  it('rơi tự do theo tích phân hình thang: vy = 90n, quãng = 2.25n² px', () => {
    const states = trace(createPlayerState(160, 100), 0, 10, OPEN);
    states.forEach((s, i) => {
      const n = i + 1;
      expect(s.vy).toBe(90 * n);
      expect(s.y).toBeCloseTo(100 + 2.25 * n * n, 9);
      expect(s.grounded).toBe(false);
    });
  });

  it('vận tốc rơi không vượt 900 px/s, mỗi bước rơi đúng 45 px', () => {
    const states = trace(createPlayerState(160, 0), 0, 40, OPEN);
    for (let i = 10; i < states.length; i++) {
      const cur = states[i];
      const prev = states[i - 1];
      expect(cur?.vy).toBe(900);
      if (cur && prev) expect(cur.y - prev.y).toBeCloseTo(45, 9);
    }
  });

  it('đứng yên trên đất thì không rung', () => {
    const s = standing();
    expect(s).toMatchObject({ y: GROUND, vy: 0, grounded: true });
    for (const t of trace(s, 0, 50)) expect(t).toEqual(s);
  });
});

describe('di chuyển ngang', () => {
  it('chạy 220 px/s và đi bộ 110 px/s trên đất', () => {
    const s = standing();
    const run = trace(s, RIGHT, 20);
    expect(run.every((t) => t.vx === 220 && t.grounded)).toBe(true);
    expect(runTo(s, RIGHT, 20).x - s.x).toBeCloseTo(220, 9);
    expect(runTo(s, RIGHT | WALK, 20).x - s.x).toBeCloseTo(110, 9);
    expect(runTo(s, LEFT, 20).x - s.x).toBeCloseTo(-220, 9);
  });

  it('nhả nút thì dừng ngay trên đất; LEFT+RIGHT thì đứng yên, giữ hướng mặt', () => {
    const moving = runTo(standing(), LEFT, 3);
    expect(moving.facingLeft).toBe(true);
    const stopped = stepPlayer(moving, 0, FLAT, TICK_SEC);
    expect(stopped.vx).toBe(0);
    expect(stopped.x).toBe(moving.x);
    const both = stepPlayer(moving, LEFT | RIGHT, FLAT, TICK_SEC);
    expect(both).toMatchObject({ vx: 0, x: moving.x, facingLeft: true });
    expect(stepPlayer(moving, RIGHT, FLAT, TICK_SEC).facingLeft).toBe(false);
  });

  it('trên không: vx tiến dần về đích với AIR_ACCEL (70 px/s mỗi bước)', () => {
    const air = runTo(standing(), RIGHT | JUMP, 1);
    expect(air).toMatchObject({ vx: 220, grounded: false });
    expect(trace(air, JUMP, 4).map((t) => t.vx)).toEqual([150, 80, 10, 0]);
    expect(trace(air, LEFT | JUMP, 7).map((t) => t.vx)).toEqual([150, 80, 10, -60, -130, -200, -220]);
    expect(trace(air, RIGHT | WALK | JUMP, 3).map((t) => t.vx)).toEqual([150, 110, 110]);
    expect(trace(air, RIGHT | JUMP, 3).map((t) => t.vx)).toEqual([220, 220, 220]);
  });
});

describe('nhảy', () => {
  it('đỉnh nhảy 106.75 px ở bước thứ 7 (107 ± 2 px), tiếp đất ở bước 14', () => {
    const s = standing();
    const states = trace(s, JUMP, 20);
    const ys = states.map((t) => t.y);
    const apex = Math.min(...ys);
    expect(GROUND - apex).toBeCloseTo(106.75, 9);
    expect(Math.abs(GROUND - apex - 107)).toBeLessThanOrEqual(2);
    expect(ys.indexOf(apex) + 1).toBe(7);
    expect(states[0]?.vy).toBe(-530);
    expect(states.findIndex((t) => t.grounded) + 1).toBe(14);
    expect(states[13]?.y).toBe(GROUND);
  });

  it('giữ JUMP chỉ nhảy một lần; nhả rồi bấm lại mới nhảy tiếp', () => {
    const landed = runTo(standing(), JUMP, 20);
    expect(landed).toMatchObject({ grounded: true, y: GROUND, jumpHeld: true });
    const released = stepPlayer(landed, 0, FLAT, TICK_SEC);
    expect(stepPlayer(released, JUMP, FLAT, TICK_SEC).vy).toBe(-530);
  });

  it('không nhảy đôi trên không', () => {
    const states = trace(standing(), (i) => (i === 0 || i >= 3 ? JUMP : 0), 13);
    expect(states.map((t) => t.vy).slice(0, 6)).toEqual([-530, -440, -350, -260, -170, -80]);
  });

  it('coyote: còn nhảy được ở 2 bước sau khi rời mép, bước thứ 3 thì không', () => {
    const atEdge = standing(195, LEDGE);
    expect(atEdge.grounded).toBe(true);
    const left = stepPlayer(atEdge, RIGHT, LEDGE, TICK_SEC);
    expect(left).toMatchObject({ grounded: false, coyoteTicks: 2 });
    const jumpAfter = (k: number): PlayerPhysicsState => runTo(left, (i) => (i === k - 1 ? JUMP : 0), k, LEDGE);
    expect(jumpAfter(1).vy).toBe(-530);
    expect(jumpAfter(2).vy).toBe(-530);
    expect(jumpAfter(3).vy).toBeGreaterThan(0);
    expect(stepPlayer(jumpAfter(1), JUMP, LEDGE, TICK_SEC).coyoteTicks).toBe(0);
  });

  it('jump buffer: lần bấm còn hiệu lực ở 2 bước sau, kể cả đã nhả nút', () => {
    const drop = createPlayerState(320, GROUND - 100);
    const landStep = trace(drop, 0, 20).findIndex((t) => t.grounded) + 1;
    expect(landStep).toBe(7);
    // bấm 1 tick ở bước p (1-based); bước landStep + 1 là bước đầu tiên đứng trên đất
    const afterPress = (p: number): PlayerPhysicsState => runTo(drop, (i) => (i === p - 1 ? JUMP : 0), landStep + 1);
    expect(afterPress(landStep).vy).toBe(-530);
    expect(afterPress(landStep - 1).vy).toBe(-530);
    expect(afterPress(landStep - 2)).toMatchObject({ grounded: true, vy: 0 });
    // giữ JUMP từ trước cửa sổ buffer tới lúc chạm đất: không có lần bấm mới nên không nhảy
    expect(runTo(drop, JUMP, landStep + 1)).toMatchObject({ grounded: true, vy: 0 });
  });
});

describe('deriveAnim và cờ', () => {
  it('IDLE / WALK / RUN / JUMP / FALL', () => {
    const s = standing();
    expect(deriveAnim(s)).toBe(AnimId.IDLE);
    expect(deriveAnim(stepPlayer(s, RIGHT | WALK, FLAT, TICK_SEC))).toBe(AnimId.WALK);
    expect(deriveAnim(stepPlayer(s, LEFT, FLAT, TICK_SEC))).toBe(AnimId.RUN);
    expect(deriveAnim(stepPlayer(s, JUMP, FLAT, TICK_SEC))).toBe(AnimId.JUMP);
    expect(deriveAnim(runTo(s, JUMP, 8))).toBe(AnimId.FALL);
    expect(deriveAnim(createPlayerState(10, 10))).toBe(AnimId.FALL);
  });

  it('physicsFlags và withServerKinematics', () => {
    const s = runTo(standing(), LEFT, 2);
    expect(physicsFlags(s)).toBe(EntityFlags.FACING_LEFT | EntityFlags.GROUNDED);
    expect(physicsFlags(createPlayerState(10, 10))).toBe(0);
    const base = { ...s, coyoteTicks: 1, jumpBufferTicks: 2, jumpHeld: true };
    const merged = withServerKinematics(base, 1, 2, 3, 4, EntityFlags.GROUNDED);
    expect(merged).toEqual({ ...base, x: 1, y: 2, vx: 3, vy: 4, grounded: true, facingLeft: false });
  });
});

describe('trạng thái, lượng tử hoá và tất định', () => {
  it('createPlayerState: đứng yên, hướng mặt theo spawn, toạ độ làm tròn 0.01', () => {
    expect(createPlayerState(1.234, 5.678, 'left')).toEqual({
      x: 1.23,
      y: 5.68,
      vx: 0,
      vy: 0,
      grounded: false,
      facingLeft: true,
      coyoteTicks: 0,
      jumpBufferTicks: 0,
      jumpHeld: false,
    });
    expect(createPlayerState(0, 0).facingLeft).toBe(false);
  });

  it('createPlayerState có grid: xác định đứng đất ngay, trùng trạng thái sau một bước đứng yên', () => {
    const spawn = createPlayerState(320, GROUND, 'right', FLAT);
    expect(spawn).toMatchObject({ grounded: true, coyoteTicks: 2 });
    expect(spawn).toEqual(standing());
    expect(createPlayerState(320, GROUND - 0.5, 'right', FLAT).grounded).toBe(false);
    expect(createPlayerState(320, GROUND - 32, 'right', FLAT).grounded).toBe(false);
    const oneWay = CollisionGrid.fromAscii(['...', '.=.', '...']);
    expect(createPlayerState(48, 32, 'right', oneWay).grounded).toBe(true);
  });

  it('round2 làm tròn 0.01 và không bao giờ trả −0', () => {
    expect(round2(12.344)).toBe(12.34);
    expect(round2(-7.125)).toBe(-7.12);
    expect(Object.is(round2(-0.001), 0)).toBe(true);
    expect(Object.is(round2(-0), 0)).toBe(true);
  });

  it('hàm thuần: không sửa state vào, cùng input cho cùng kết quả, mọi số đã lượng tử hoá', () => {
    const script = (i: number): number => [RIGHT, RIGHT | JUMP, LEFT | WALK, 0, JUMP, LEFT][(i * 7) % 6] ?? 0;
    const start = Object.freeze(standing());
    const a = trace(start, script, 300);
    const b = trace(start, script, 300);
    expect(a).toEqual(b);
    for (const s of a) {
      for (const v of [s.x, s.y, s.vx, s.vy]) expect(round2(v)).toBe(v);
    }
  });
});

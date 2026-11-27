import { describe, expect, it } from 'vitest';
import { Buttons, TICK_SEC } from '../constants';
import { CollisionGrid } from './collision-grid';
import { stepPlayer } from './player-physics';
import { createPlayerState, isBelowMap, type PlayerPhysicsState } from './player-state';

const { LEFT, RIGHT, JUMP } = Buttons;
const GROUND = 256;
const E = '.'.repeat(20);
const FLOOR = '#'.repeat(20);

/** Lưới 20×10: hàng 0..7 cho theo tham số (thiếu thì trống), hàng 8..9 là đất (trừ khi truyền `floor`). */
function world(rows: Record<number, string>, floor = FLOOR): CollisionGrid {
  return CollisionGrid.fromAscii([...Array.from({ length: 8 }, (_, r) => rows[r] ?? E), floor, floor]);
}

function trace(s: PlayerPhysicsState, input: number, n: number, grid: CollisionGrid): PlayerPhysicsState[] {
  const out: PlayerPhysicsState[] = [];
  let cur = s;
  for (let i = 0; i < n; i++) {
    cur = stepPlayer(cur, input, grid, TICK_SEC);
    out.push(cur);
  }
  return out;
}

function runTo(s: PlayerPhysicsState, input: number, n: number, grid: CollisionGrid): PlayerPhysicsState {
  return trace(s, input, n, grid).at(-1) ?? s;
}

function standing(x: number, grid: CollisionGrid): PlayerPhysicsState {
  return stepPlayer(createPlayerState(x, GROUND), 0, grid, TICK_SEC);
}

describe('tường và trần', () => {
  // tường cao 3 tile ở cột 3 và cột 15
  const WALLS = world({ 5: '...#...........#....', 6: '...#...........#....', 7: '...#...........#....' });

  it('chạy vào tường hai chiều thì dừng sát tường, vx = 0', () => {
    const s = standing(300, WALLS);
    const right = runTo(s, RIGHT, 30, WALLS);
    expect(right).toMatchObject({ x: 15 * 32 - 10, vx: 0, grounded: true, facingLeft: false });
    const left = runTo(s, LEFT, 30, WALLS);
    expect(left).toMatchObject({ x: 4 * 32 + 10, vx: 0, grounded: true, facingLeft: true });
  });

  it('nhảy đụng trần: đỉnh đầu dừng ở mặt dưới tile rắn, vy = 0, rồi rơi lại xuống đất', () => {
    // trần ở hàng 5 cột 4..9, mặt dưới y = 192; khe cao 64 px dưới trần
    const grid = world({ 5: '....######..........' });
    const states = trace(standing(200, grid), JUMP, 12, grid);
    expect(states[0]).toMatchObject({ y: 192 + 44, vy: 0, grounded: false });
    expect(Math.min(...states.map((t) => t.y - 44))).toBe(192);
    expect(states.at(-1)).toMatchObject({ y: GROUND, grounded: true });
  });
});

describe('platform một chiều', () => {
  it('nhảy từ dưới lên xuyên qua rồi đáp lên mặt trên', () => {
    // platform hàng 5 (mặt trên y = 160, cao hơn đất 96 px < đỉnh nhảy 106.75 px)
    const grid = world({ 5: '....======..........' });
    const states = trace(standing(200, grid), JUMP, 30, grid);
    const end = states.at(-1);
    expect(end).toMatchObject({ y: 160, grounded: true, vy: 0 });
    expect(states.some((t) => t.y < 160)).toBe(true);
    // đứng yên trên platform không rơi xuyên
    if (end) expect(runTo(end, 0, 20, grid)).toMatchObject({ y: 160, grounded: true });
  });

  it('rơi từ trên xuống thì được đỡ; đi ra khỏi mép platform thì rơi xuống đất', () => {
    const grid = world({ 5: '....======..........' });
    const onTop = runTo(createPlayerState(200, 40), 0, 20, grid);
    expect(onTop).toMatchObject({ y: 160, grounded: true });
    expect(runTo(onTop, RIGHT, 30, grid)).toMatchObject({ y: GROUND, grounded: true });
  });

  it('nhảy không qua được mặt trên (platform cao 128 px) thì rơi xuyên trở lại đất', () => {
    const grid = world({ 4: '....======..........' });
    const states = trace(standing(200, grid), JUMP, 30, grid);
    expect(states.some((t) => t.y === 128)).toBe(false);
    expect(states.at(-1)).toMatchObject({ y: GROUND, grounded: true });
  });

  it('không chặn chuyển động ngang', () => {
    const grid = world({ 7: '........==..........' });
    const s = standing(200, grid);
    expect(runTo(s, RIGHT, 20, grid).x).toBeCloseTo(420, 9);
  });
});

describe('không xuyên ở 45 px/tick', () => {
  // sàn dày 1 tile ở hàng 60 (mặt trên 1920), bên dưới trống
  const rows = Array.from({ length: 80 }, (_, r) => (r === 60 ? '##########' : '..........'));
  const grid = CollisionGrid.fromAscii(rows);

  it('rơi 900 px/s xuống sàn mỏng luôn dừng đúng mặt sàn, với mọi độ lệch ban đầu', () => {
    for (let off = 0; off < 45; off += 0.5) {
      for (const x of [16, 100, 175.5, 304]) {
        const states = trace(createPlayerState(x, off), 0, 80, grid);
        const landIdx = states.findIndex((t) => t.grounded);
        expect(landIdx).toBeGreaterThan(0);
        expect(states[landIdx - 1]?.vy).toBe(900);
        expect(states.every((t) => t.y <= 1920)).toBe(true);
        expect(states.at(-1)).toMatchObject({ y: 1920, grounded: true });
      }
    }
  });
});

describe('biên map', () => {
  const grid = world({});

  it('tường vô hình hai bên mép map', () => {
    expect(runTo(standing(40, grid), LEFT, 10, grid)).toMatchObject({ x: 10, vx: 0 });
    expect(runTo(standing(600, grid), RIGHT, 10, grid)).toMatchObject({ x: 630, vx: 0 });
    expect(runTo(standing(40, grid), LEFT | JUMP, 6, grid)).toMatchObject({ x: 10, vx: 0, grounded: false });
  });

  it('trạng thái ngoài biên bị kẹp lại trong map', () => {
    expect(stepPlayer(createPlayerState(-50, GROUND), 0, grid, TICK_SEC).x).toBe(10);
    expect(stepPlayer(createPlayerState(9999, GROUND), RIGHT, grid, TICK_SEC)).toMatchObject({ x: 630, vx: 0 });
  });
});

describe('rơi khỏi đáy map', () => {
  // hố rộng 4 tile ở cột 8..11; map cao 320 px
  const grid = world({}, '########....########');

  it('báo cho người gọi khi cả hitbox đã ở dưới mép dưới map; stepPlayer không tự respawn', () => {
    const s = standing(200, grid);
    expect(isBelowMap(s, grid)).toBe(false);
    const states = trace(s, RIGHT, 60, grid);
    const first = states.findIndex((t) => isBelowMap(t, grid));
    expect(first).toBeGreaterThan(0);
    const prev = states[first - 1];
    const hit = states[first];
    expect(prev && prev.y - 44 < 320).toBe(true);
    expect(hit && hit.y - 44 >= 320).toBe(true);
    // tiếp tục rơi bình thường ở 900 px/s, không NaN, vẫn trong tường vô hình hai bên
    const later = states.at(-1);
    expect(later?.vy).toBe(900);
    expect(Number.isFinite(later?.y)).toBe(true);
    expect(later && later.x >= 10 && later.x <= 630).toBe(true);
  });
});

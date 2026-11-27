// Sinh lại fixture golden run (chỉ chạy khi được yêu cầu, bình thường bị skip):
//   Git Bash:   DW_UPDATE_GOLDEN=1 pnpm --filter @dw/shared exec vitest run src/physics/__fixtures__/generate-golden-run.spec.ts
//   PowerShell: $env:DW_UPDATE_GOLDEN='1'; pnpm --filter @dw/shared exec vitest run src/physics/__fixtures__/generate-golden-run.spec.ts
// Đổi thuật toán `stepPlayer` hay hằng số vật lý thì phải sinh lại, commit fixture và tăng PROTOCOL_VERSION (PROTOCOL.md mục 9).

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Buttons, JUMP_VELOCITY, GRAVITY, TICK_SEC, TILE_SIZE } from '../../constants';
import { CollisionGrid, TileKind } from '../collision-grid';
import { replayGoldenRun, type GoldenRunFixture, type GoldenRunInput } from '../golden-replay';
import { stepPlayer } from '../player-physics';
import { createPlayerState, isBelowMap, type PlayerPhysicsState } from '../player-state';

const STEPS = 10_000;
const SEED = 20_261_127;

// 48×16 tile: tường vô hình hai bên, bậc cao 2 tile, trần thấp, platform một chiều 2 tầng, hố rơi khỏi đáy map.
const ROWS: readonly string[] = [
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '................................................',
  '..........====........................====......',
  '................................................',
  '.....====...........######..........====........',
  '.......................................#........',
  '..........######..........====.......###........',
  '...##.................====..........###.........',
  '...##.......................#......####.........',
  '#############################...################',
  '#############################...################',
];
const SPAWN_X = 8 * TILE_SIZE + TILE_SIZE / 2;
const SPAWN_Y = 14 * TILE_SIZE;

/** LCG 32 bit; chỉ dùng một lần để tạo chuỗi input, chuỗi này được lưu nguyên vào fixture. */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0;
    return s / 4_294_967_296;
  };
}

function pickDir(r: number): number {
  if (r < 0.12) return 0;
  if (r < 0.48) return Buttons.RIGHT;
  if (r < 0.84) return Buttons.LEFT;
  if (r < 0.9) return Buttons.LEFT | Buttons.RIGHT;
  return Buttons.RIGHT;
}

/** Các đoạn giữ nút 1..40 tick; nút nhảy: không bấm, giữ cả đoạn, hoặc nhấp ngẫu nhiên (thử coyote/buffer). */
function buildInputs(rng: () => number): string {
  let out = '';
  while (out.length < STEPS) {
    const base = pickDir(rng()) | (rng() < 0.3 ? Buttons.WALK : 0);
    const len = 1 + Math.floor(rng() * 40);
    const jumpMode = rng();
    let jump = false;
    for (let i = 0; i < len && out.length < STEPS; i++) {
      if (jumpMode < 0.35) jump = false;
      else if (jumpMode < 0.55) jump = true;
      else if (rng() < 0.3) jump = !jump;
      out += (base | (jump ? Buttons.JUMP : 0)).toString(16);
    }
  }
  return out;
}

interface Stats {
  [key: string]: number;
}

function supportKind(grid: CollisionGrid, s: PlayerPhysicsState): number {
  const row = s.y / TILE_SIZE;
  const a = grid.tileAt(Math.floor((s.x - 10) / TILE_SIZE), row);
  const b = grid.tileAt(Math.ceil((s.x + 10) / TILE_SIZE) - 1, row);
  return a === TileKind.SOLID || b === TileKind.SOLID ? TileKind.SOLID : TileKind.ONE_WAY;
}

function collectStats(input: GoldenRunInput): Stats {
  const grid = CollisionGrid.fromAscii(input.rows);
  const spawn = createPlayerState(input.spawnX, input.spawnY);
  const st: Stats = {};
  let s = spawn;
  let prevJump = false;
  const jumpStartVy = -JUMP_VELOCITY + GRAVITY * TICK_SEC;
  for (let i = 0; i < input.inputs.length; i++) {
    const buttons = parseInt(input.inputs.charAt(i), 16);
    const jumpDown = (buttons & Buttons.JUMP) !== 0;
    const prev = s;
    s = stepPlayer(s, buttons, grid, TICK_SEC);
    const inc = (k: string): void => void (st[k] = (st[k] ?? 0) + 1);
    if (s.vy === jumpStartVy) {
      inc('jumps');
      if (!prev.grounded) inc('coyoteJumps');
      if (!(jumpDown && !prevJump)) inc('bufferedJumps');
    }
    if (!s.grounded && prev.vy < 0 && s.vy === 0) inc('ceilingHits');
    const dir = ((buttons & Buttons.RIGHT) !== 0 ? 1 : 0) - ((buttons & Buttons.LEFT) !== 0 ? 1 : 0);
    if (dir !== 0 && s.vx === 0) inc(s.x === 10 ? 'edgeLeft' : s.x === grid.widthPx - 10 ? 'edgeRight' : 'wallHits');
    if (s.grounded && !prev.grounded && supportKind(grid, s) === TileKind.ONE_WAY) inc('oneWayLandings');
    if (s.grounded && Math.abs(s.vx) === 110) inc('walkSteps');
    if (s.grounded && Math.abs(s.vx) === 220) inc('runSteps');
    st['maxFall'] = Math.max(st['maxFall'] ?? 0, s.vy);
    if (isBelowMap(s, grid)) {
      s = spawn;
      inc('respawns');
    }
    prevJump = jumpDown;
  }
  return st;
}

describe.runIf(process.env['DW_UPDATE_GOLDEN'] === '1')('sinh fixture golden run', () => {
  it('ghi __fixtures__/golden-run.json', () => {
    const input: GoldenRunInput = {
      rows: ROWS,
      spawnX: SPAWN_X,
      spawnY: SPAWN_Y,
      inputs: buildInputs(makeRng(SEED)),
      checkpointEvery: 100,
    };
    const stats = collectStats(input);
    console.log(JSON.stringify(stats));
    const fixture: GoldenRunFixture & { description: string; seed: number } = {
      description:
        'Golden run 10.000 bước của stepPlayer (ARCHITECTURE.md mục 9.6). Sinh bằng generate-golden-run.spec.ts.',
      seed: SEED,
      ...input,
      ...replayGoldenRun(input),
    };
    expect(fixture.steps).toBe(STEPS);
    const out = fileURLToPath(new URL('./golden-run.json', import.meta.url));
    writeFileSync(out, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
  });
});

// Phát lại golden run vật lý (ARCHITECTURE.md mục 9.6 ý 5): cùng fixture chạy ở Vitest (Node)
// và ở `e2e/physics-parity.spec.ts` (Chromium, Firefox, WebKit); kết quả phải trùng khít.

import { TICK_SEC } from '../constants';
import { CollisionGrid } from './collision-grid';
import { stepPlayer } from './player-physics';
import { createPlayerState, isBelowMap, type PlayerPhysicsState } from './player-state';

export interface GoldenRunInput {
  /** Lưới dạng chữ (`.` `#` `=`), xem `CollisionGrid.fromAscii`. */
  readonly rows: readonly string[];
  readonly spawnX: number;
  readonly spawnY: number;
  /** Mỗi bước một chữ số hex = `buttons` (0..f). Độ dài = số bước. */
  readonly inputs: string;
  /** Ghi một checkpoint sau mỗi N bước. */
  readonly checkpointEvery: number;
}

export interface GoldenCheckpoint {
  /** Số bước đã chạy (1-based). */
  readonly step: number;
  readonly state: PlayerPhysicsState;
}

export interface GoldenRunResult {
  readonly steps: number;
  /** Số lần rơi khỏi đáy map và được đặt lại về spawn (giống server, D-38). */
  readonly respawns: number;
  /** FNV-1a 32 bit (hex 8 ký tự) băm trạng thái sau MỌI bước. */
  readonly digest: string;
  readonly checkpoints: readonly GoldenCheckpoint[];
  readonly final: PlayerPhysicsState;
}

export type GoldenRunFixture = GoldenRunInput & GoldenRunResult;

const FNV_OFFSET = 0x811c9dc5;

/** h × 16777619 mod 2³² không dùng Math.imul: 16777619 = 2²⁴ + 403, mọi tích trung gian < 2⁴² nên chính xác. */
function fnvByte(h: number, byte: number): number {
  const v = (h ^ byte) >>> 0;
  return (v * 403 + ((v << 24) >>> 0)) >>> 0;
}

function fnvInt(h: number, n: number): number {
  const v = n | 0;
  let r = fnvByte(h, v & 0xff);
  r = fnvByte(r, (v >>> 8) & 0xff);
  r = fnvByte(r, (v >>> 16) & 0xff);
  return fnvByte(r, (v >>> 24) & 0xff);
}

/** Băm một trạng thái đã lượng tử hoá: x, y, vx, vy theo đơn vị 0.01 (số nguyên chính xác) và các trường nguyên. */
export function hashPhysicsState(h: number, s: PlayerPhysicsState): number {
  let r = fnvInt(h, Math.round(s.x * 100));
  r = fnvInt(r, Math.round(s.y * 100));
  r = fnvInt(r, Math.round(s.vx * 100));
  r = fnvInt(r, Math.round(s.vy * 100));
  r = fnvInt(r, (s.grounded ? 1 : 0) | (s.facingLeft ? 2 : 0) | (s.jumpHeld ? 4 : 0));
  r = fnvInt(r, s.coyoteTicks);
  return fnvInt(r, s.jumpBufferTicks);
}

export function replayGoldenRun(input: GoldenRunInput): GoldenRunResult {
  const grid = CollisionGrid.fromAscii(input.rows);
  const spawn = createPlayerState(input.spawnX, input.spawnY);
  const checkpoints: GoldenCheckpoint[] = [];
  let state = spawn;
  let respawns = 0;
  let h = FNV_OFFSET;
  for (let i = 0; i < input.inputs.length; i++) {
    const buttons = parseInt(input.inputs.charAt(i), 16);
    if (Number.isNaN(buttons)) throw new RangeError(`replayGoldenRun: input lạ ở bước ${i + 1}`);
    state = stepPlayer(state, buttons, grid, TICK_SEC);
    if (isBelowMap(state, grid)) {
      state = spawn;
      respawns++;
    }
    h = hashPhysicsState(h, state);
    if ((i + 1) % input.checkpointEvery === 0) checkpoints.push({ step: i + 1, state });
  }
  return {
    steps: input.inputs.length,
    respawns,
    digest: h.toString(16).padStart(8, '0'),
    checkpoints,
    final: state,
  };
}

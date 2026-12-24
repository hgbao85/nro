// Dự đoán + reconcile (P1-42, PROTOCOL.md mục 7.6) trên lưới va chạm thật của dawn_village.
import dawnVillageRaw from '@dw/shared/content/maps/dawn_village.tmj?raw';
import {
  Buttons,
  CollisionGrid,
  createPlayerState,
  DEFAULT_SPAWN_NAME,
  EntityFlags,
  parseTiledMap,
  physicsFlags,
  stepPlayer,
  TICK_SEC,
  type PlayerPhysicsState,
  type WorldSnapshot,
} from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { PredictionSystem, type PredictionPort } from './prediction-system';
import { randomMaskSteps, runPredictionSim, type SimSpawn } from './testing/prediction-sim';

const parsed = (() => {
  const result = parseTiledMap('dawn_village', JSON.parse(dawnVillageRaw) as unknown);
  if (!result.ok) throw new Error(`dawn_village lỗi: ${JSON.stringify(result.issues)}`);
  return result.map;
})();
const grid = new CollisionGrid(parsed.collision.widthTiles, parsed.collision.heightTiles, parsed.collision.values);
const spawnPoint = parsed.spawns.find((s) => s.name === DEFAULT_SPAWN_NAME);
if (spawnPoint === undefined) throw new Error('dawn_village thiếu spawn default');
const spawn: SimSpawn = { x: spawnPoint.x, y: spawnPoint.y, facing: spawnPoint.facing };

interface Harness {
  prediction: PredictionSystem;
  sent: [number, number][];
  jumps: () => number;
  setButtons(b: number): void;
  setAccept(accept: boolean): void;
}

function harness(opts: { recentStepCount?: number } = {}): Harness {
  const sent: [number, number][] = [];
  let buttons = 0;
  let accept = true;
  let jumps = 0;
  const port: PredictionPort = {
    sendInput: (seq, b) => {
      if (!accept) return false;
      sent.push([seq, b]);
      return true;
    },
  };
  const prediction = new PredictionSystem(port, () => buttons, { ...opts, onLocalJump: () => jumps++ });
  return {
    prediction,
    sent,
    jumps: () => jumps,
    setButtons: (b) => (buttons = b),
    setAccept: (a) => (accept = a),
  };
}

/** Vào map, mở cổng và chạy `steps` bước 50 ms bắt đầu từ thời điểm `t0`; trả thời điểm cuối. */
function enterAndRun(h: Harness, steps: number, t0 = 1_000): number {
  h.prediction.enterMap(spawn, grid);
  h.prediction.setActive(true);
  h.prediction.advance(t0);
  let t = t0;
  for (let i = 0; i < steps; i++) {
    t += 50;
    h.prediction.advance(t);
  }
  return t;
}

function snapshotOf(state: PlayerPhysicsState, ackSeq: number, dx = 0): WorldSnapshot {
  return [100, ackSeq, [state.x + dx, state.y, state.vx, state.vy, physicsFlags(state)], []];
}

describe('PredictionSystem — vòng lặp với server giả', () => {
  it('100 mask ngẫu nhiên, trễ 0–3 tick: không lần sửa nào, dự đoán luôn bằng trạng thái server chạy lại', () => {
    const steps = randomMaskSteps(20_261_204, 100);
    const { prediction, server, checks, sent, localJumps, maxPending } = runPredictionSim({
      grid,
      spawn,
      seed: 7,
      steps,
    });
    expect(checks.length).toBeGreaterThan(steps.length / 2);
    expect(maxPending).toBeGreaterThanOrEqual(4);
    expect(checks.some((c) => c.predicted.x !== spawn.x)).toBe(true);
    for (const c of checks) {
      expect(c.corrections).toBe(0);
      expect(c.predicted).toEqual(c.expected);
    }
    expect(prediction.corrections).toBe(0);
    expect(prediction.correctionsOver2Px).toBe(0);
    expect(prediction.pendingCount).toBe(0);
    expect(server.lastProcessedSeq).toBe(prediction.nextSeq - 1);
    expect(sent.size).toBe(prediction.nextSeq - 1);
    expect(prediction.predicted).toEqual(server.phys);
    expect(prediction.server).toEqual({ x: server.phys.x, y: server.phys.y });
    expect(prediction.ackSeq).toBe(server.lastProcessedSeq);
    expect(localJumps).toBeGreaterThan(0);
  });

  it('server bỏ input #37: có ít nhất một lần sửa rồi hội tụ', () => {
    const steps = new Array<number>(120).fill(Buttons.RIGHT);
    const { prediction, server, checks } = runPredictionSim({ grid, spawn, seed: 11, steps, skipSeqs: new Set([37]) });
    expect(prediction.corrections).toBeGreaterThanOrEqual(1);
    for (const c of checks) expect(c.predicted).toEqual(c.expected);
    const after = checks.filter((c) => c.ackSeq >= 37);
    expect(after.length).toBeGreaterThan(0);
    expect(after[after.length - 1]?.corrections).toBe(after[0]?.corrections);
    expect(prediction.predicted).toEqual(server.phys);
  });
});

describe('PredictionSystem — reconcile', () => {
  it('lệch 0,3 px: bỏ qua, giữ dự đoán', () => {
    const h = harness();
    enterAndRun(h, 3);
    const before = h.prediction.predicted;
    h.prediction.reconcile(snapshotOf(before, 3, 0.3));
    expect(h.prediction.corrections).toBe(0);
    expect(h.prediction.predicted).toBe(before);
    expect(h.prediction.server).toEqual({ x: before.x + 0.3, y: before.y });
  });

  it('lệch 10 px: làm mượt tuyến tính 10 → 5 (50 ms) → 0 (100 ms)', () => {
    const h = harness();
    const t = enterAndRun(h, 3);
    const x0 = h.prediction.predicted.x;
    h.prediction.reconcile(snapshotOf(h.prediction.predicted, 3, 10));
    expect(h.prediction.corrections).toBe(1);
    expect(h.prediction.correctionsOver2Px).toBe(1);
    expect(h.prediction.predicted.x).toBe(x0 + 10);
    expect(h.prediction.renderPosition(t).x).toBeCloseTo(x0, 6);
    expect(h.prediction.renderPosition(t + 50).x).toBeCloseTo(x0 + 5, 6);
    expect(h.prediction.renderPosition(t + 100).x).toBeCloseTo(x0 + 10, 6);
  });

  it('lệch 80 px: snap ngay', () => {
    const h = harness();
    const t = enterAndRun(h, 3);
    const x0 = h.prediction.predicted.x;
    h.prediction.reconcile(snapshotOf(h.prediction.predicted, 3, 80));
    expect(h.prediction.corrections).toBe(1);
    expect(h.prediction.renderPosition(t).x).toBeCloseTo(x0 + 80, 6);
  });

  it('snapCount chỉ tăng khi lệch ≥ RECONCILE_SNAP_PX (64 px); serverFlags là cờ self của snapshot', () => {
    const h = harness();
    enterAndRun(h, 3);
    expect(h.prediction.snapCount).toBe(0);
    expect(h.prediction.serverFlags).toBe(physicsFlags(h.prediction.predicted)); // cờ của spawn trước snapshot đầu
    h.prediction.reconcile(snapshotOf(h.prediction.predicted, 3, 63));
    expect([h.prediction.snapCount, h.prediction.lastSnapErrPx]).toEqual([0, null]);
    h.prediction.reconcile(snapshotOf(h.prediction.predicted, 3, 64));
    expect([h.prediction.snapCount, Math.round(h.prediction.lastSnapErrPx ?? 0)]).toEqual([1, 64]); // + sai lệch
    const p = h.prediction.predicted;
    h.prediction.reconcile([101, 3, [p.x, p.y, p.vx, p.vy, EntityFlags.FACING_LEFT], []]);
    expect(h.prediction.serverFlags).toBe(EntityFlags.FACING_LEFT);
    expect(h.prediction.corrections).toBe(2);
  });

  it('lệch 1 px chỉ tăng corrections, không tăng correctionsOver2Px', () => {
    const h = harness();
    enterAndRun(h, 2);
    h.prediction.reconcile(snapshotOf(h.prediction.predicted, 2, 1));
    expect(h.prediction.corrections).toBe(1);
    expect(h.prediction.correctionsOver2Px).toBe(0);
  });

  it('sau suspend() (map:enter) tới enterMap(): snapshot không đổi dự đoán, không tính lần sửa', () => {
    const h = harness();
    enterAndRun(h, 3);
    const frozen = h.prediction.predicted;
    h.prediction.suspend();
    h.prediction.reconcile(snapshotOf(frozen, 3, 500));
    expect(h.prediction.predicted).toBe(frozen);
    expect(h.prediction.corrections).toBe(0);
    expect(h.prediction.ackSeq).toBe(3);
    h.prediction.enterMap(spawn, grid);
    expect(h.prediction.server).toEqual({ x: spawn.x, y: spawn.y });
    h.prediction.reconcile(snapshotOf(h.prediction.predicted, 3));
    expect(h.prediction.corrections).toBe(0);
  });

  it('chạy lại input còn chờ từ trạng thái server; cờ GROUNDED/FACING_LEFT lấy từ server', () => {
    const h = harness();
    h.setButtons(Buttons.LEFT);
    enterAndRun(h, 5);
    expect(h.prediction.pendingCount).toBe(5);
    const run = (s: PlayerPhysicsState, n: number): PlayerPhysicsState => {
      let out = s;
      for (let i = 0; i < n; i++) out = stepPlayer(out, Buttons.LEFT, grid, TICK_SEC);
      return out;
    };
    const atAck = run(createPlayerState(spawn.x, spawn.y, spawn.facing, grid), 2);
    const flags = EntityFlags.GROUNDED | EntityFlags.FACING_LEFT;
    h.prediction.reconcile([10, 2, [atAck.x - 30, atAck.y, atAck.vx, atAck.vy, flags], []]);
    expect(h.prediction.pendingCount).toBe(3);
    expect(h.prediction.ackSeq).toBe(2);
    expect(h.prediction.predicted).toEqual(run({ ...atAck, x: atAck.x - 30 }, 3));
    expect(h.prediction.corrections).toBe(1);
  });
});

describe('PredictionSystem — bước cố định, cổng gửi, seq', () => {
  it('frame 1000 ms (tab vừa hiện lại) → đúng 1 bước, không gửi dồn', () => {
    const h = harness();
    enterAndRun(h, 0, 1_000);
    h.prediction.advance(2_000);
    expect(h.sent).toEqual([[1, 0]]);
  });

  it('chưa vào map hoặc cổng chưa mở → không gửi', () => {
    const h = harness();
    h.prediction.advance(0);
    h.prediction.advance(500);
    h.prediction.enterMap(spawn, grid);
    h.prediction.advance(1_000);
    h.prediction.advance(1_400);
    expect(h.sent).toEqual([]);
    h.prediction.setActive(true);
    h.prediction.advance(1_420);
    expect(h.sent).toEqual([]);
    h.prediction.advance(1_450);
    expect(h.sent.map(([seq]) => seq)).toEqual([1]);
    h.prediction.setActive(false);
    h.prediction.advance(2_000);
    expect(h.sent.length).toBe(1);
  });

  it('sendInput trả false → ngừng bước, seq không tăng', () => {
    const h = harness();
    h.setButtons(Buttons.RIGHT);
    enterAndRun(h, 2);
    const x = h.prediction.predicted.x;
    h.setAccept(false);
    h.prediction.advance(2_000);
    h.prediction.advance(2_050);
    expect(h.prediction.nextSeq).toBe(3);
    expect(h.prediction.predicted.x).toBe(x);
    h.setAccept(true);
    h.prediction.advance(2_100);
    expect(h.sent.at(-1)?.[0]).toBe(3);
  });

  it('suspend() giữ nextSeq, bỏ input chờ; resetSequence() đưa seq về 1', () => {
    const h = harness();
    enterAndRun(h, 4);
    expect(h.prediction.nextSeq).toBe(5);
    h.prediction.suspend();
    expect(h.prediction.nextSeq).toBe(5);
    expect(h.prediction.pendingCount).toBe(0);
    h.prediction.advance(5_000);
    expect(h.sent.length).toBe(4);
    enterAndRun(h, 1, 5_000);
    expect(h.sent.map(([seq]) => seq)).toEqual([1, 2, 3, 4, 5]);
    h.prediction.resetSequence();
    expect(h.prediction.nextSeq).toBe(1);
    expect(h.prediction.ackSeq).toBe(0);
    expect(h.prediction.pendingCount).toBe(0);
    enterAndRun(h, 1, 5_050);
    expect(h.sent.at(-1)).toEqual([1, 0]);
  });

  it('onLocalJump đúng một lần mỗi cú nhảy, không gọi khi replay', () => {
    const h = harness();
    h.setButtons(Buttons.JUMP);
    let t = enterAndRun(h, 6);
    expect(h.jumps()).toBe(1);
    h.prediction.reconcile(
      snapshotOf({ ...h.prediction.predicted, x: spawn.x, y: spawn.y, vx: 0, vy: 0, grounded: true }, 0),
    );
    expect(h.jumps()).toBe(1);
    h.setButtons(0);
    for (let i = 0; i < 40; i++) h.prediction.advance((t += 50));
    expect(h.prediction.predicted.grounded).toBe(true);
    h.setButtons(Buttons.JUMP);
    h.prediction.advance((t += 50));
    expect(h.jumps()).toBe(2);
  });

  it('recentStepY: y sau mỗi bước, cũ trước mới sau, giữ đúng số bước gần nhất', () => {
    const h = harness({ recentStepCount: 4 });
    h.setButtons(Buttons.JUMP);
    h.prediction.enterMap(spawn, grid);
    h.prediction.setActive(true);
    h.prediction.advance(0);
    const ys: number[] = [];
    for (let i = 1; i <= 6; i++) {
      h.prediction.advance(i * 50);
      ys.push(h.prediction.predicted.y);
    }
    expect(h.prediction.recentStepY).toEqual(ys.slice(-4));
    expect(harness().prediction.recentStepY).toEqual([]);
    h.prediction.enterMap(spawn, grid);
    expect(h.prediction.recentStepY).toEqual([]);
  });
});

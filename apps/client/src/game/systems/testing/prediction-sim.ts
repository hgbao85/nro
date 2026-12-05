// Tiện ích test cho prediction-system: server giả chạy `stepPlayer` trên input nhận qua "mạng" có độ trễ, và vòng
// mô phỏng client ↔ server có seed. Chỉ test import file này; mã chạy thật không dùng.
// - Input client → server: trễ 0–3 tick, giữ thứ tự (như TCP); mỗi tick server xử lý 0–3 input đã tới (cap ngẫu nhiên),
//   input trong `skipSeqs` được ack mà không step (như input bị server bỏ, PROTOCOL.md mục 7.2).
// - Snapshot server → client: `[tick, lastProcessedSeq, round2 self, []]`, trễ 0–3 tick, giữ thứ tự.
// - Frame client dài ngẫu nhiên 8–34 ms; server tick đúng mỗi 50 ms thời gian mô phỏng.
import {
  createPlayerState,
  physicsFlags,
  stepPlayer,
  TICK_MS,
  TICK_SEC,
  type CollisionGrid,
  type Facing,
  type PlayerPhysicsState,
  type WorldSnapshot,
} from '@dw/shared';
import { createRng, randInt, type Rng } from '../../assets/procedural/prng';
import { PredictionSystem } from '../prediction-system';

export interface SimSpawn {
  x: number;
  y: number;
  facing: Facing;
}

export class LoopbackServer {
  phys: PlayerPhysicsState;
  lastProcessedSeq = 0;
  tick = 0;
  private readonly baseline: PlayerPhysicsState;
  private readonly inbox: { at: number; seq: number; buttons: number }[] = [];
  private readonly states = new Map<number, PlayerPhysicsState>();
  private lastDeliverAt = 0;

  constructor(
    private readonly grid: CollisionGrid,
    spawn: SimSpawn,
    private readonly rng: Rng,
    private readonly skipSeqs: ReadonlySet<number> = new Set(),
  ) {
    this.phys = createPlayerState(spawn.x, spawn.y, spawn.facing, grid);
    this.baseline = this.phys;
  }

  /** Input gửi lúc server đang ở `tick`; tới nơi sau 0–3 tick, không vượt input gửi trước. */
  send(seq: number, buttons: number): void {
    const at = Math.max(this.lastDeliverAt, this.tick + randInt(this.rng, 0, 3));
    this.lastDeliverAt = at;
    this.inbox.push({ at, seq, buttons });
  }

  runTick(): WorldSnapshot {
    this.tick++;
    const cap = randInt(this.rng, 0, 3);
    for (let taken = 0; taken < cap; taken++) {
      const next = this.inbox[0];
      if (next === undefined || next.at > this.tick) break;
      this.inbox.shift();
      this.lastProcessedSeq = next.seq;
      if (!this.skipSeqs.has(next.seq)) this.phys = stepPlayer(this.phys, next.buttons, this.grid, TICK_SEC);
      this.states.set(next.seq, this.phys);
    }
    const p = this.phys;
    return [this.tick, this.lastProcessedSeq, [p.x, p.y, p.vx, p.vy, physicsFlags(p)], []];
  }

  /** Trạng thái server sau khi xử lý `seq` (0 = lúc vào map). */
  stateAfter(seq: number): PlayerPhysicsState {
    return seq === 0 ? this.baseline : (this.states.get(seq) ?? this.baseline);
  }

  get backlog(): number {
    return this.inbox.length;
  }
}

export interface ReconcileCheck {
  ackSeq: number;
  corrections: number;
  predicted: PlayerPhysicsState;
  /** Trạng thái server tại `ackSeq` rồi chạy lại mọi input client đã gửi sau đó. */
  expected: PlayerPhysicsState;
}

export interface PredictionSimOptions {
  grid: CollisionGrid;
  spawn: SimSpawn;
  seed: number;
  /** Bitmask của từng bước cố định, theo thứ tự; hết danh sách thì client ngừng gửi. */
  steps: readonly number[];
  skipSeqs?: ReadonlySet<number>;
}

export interface PredictionSimResult {
  prediction: PredictionSystem;
  server: LoopbackServer;
  checks: ReconcileCheck[];
  sent: ReadonlyMap<number, number>;
  localJumps: number;
  /** Số input chờ xác nhận lớn nhất quan sát được (độ trễ thật sự được thử). */
  maxPending: number;
}

const MAX_SIM_FRAMES = 200_000;

export function runPredictionSim(opts: PredictionSimOptions): PredictionSimResult {
  const rng = createRng(opts.seed);
  const server = new LoopbackServer(opts.grid, opts.spawn, rng, opts.skipSeqs);
  const sent = new Map<number, number>();
  const checks: ReconcileCheck[] = [];
  let stepIndex = 0;
  let localJumps = 0;
  let maxPending = 0;
  const prediction = new PredictionSystem(
    {
      sendInput: (seq, buttons) => {
        sent.set(seq, buttons);
        server.send(seq, buttons);
        return true;
      },
    },
    () => opts.steps[stepIndex++] ?? 0,
    { onLocalJump: () => localJumps++ },
  );
  prediction.enterMap(opts.spawn, opts.grid);
  prediction.setActive(true);

  const expectedAt = (ackSeq: number): PlayerPhysicsState => {
    let state = server.stateAfter(ackSeq);
    for (let seq = ackSeq + 1; seq < prediction.nextSeq; seq++) {
      state = stepPlayer(state, sent.get(seq) ?? 0, opts.grid, TICK_SEC);
    }
    return state;
  };

  const inflight: { at: number; snap: WorldSnapshot }[] = [];
  let lastSnapAt = 0;
  let now = 1_000;
  let nextTickAt = now + TICK_MS;
  prediction.advance(now);
  for (let frame = 0; frame < MAX_SIM_FRAMES; frame++) {
    now += randInt(rng, 8, 34);
    for (let head = inflight[0]; head !== undefined && head.at <= now; head = inflight[0]) {
      inflight.shift();
      prediction.reconcile(head.snap);
      const ackSeq = head.snap[1];
      checks.push({
        ackSeq,
        corrections: prediction.corrections,
        predicted: prediction.predicted,
        expected: expectedAt(ackSeq),
      });
    }
    if (stepIndex >= opts.steps.length) prediction.setActive(false);
    prediction.advance(now);
    maxPending = Math.max(maxPending, prediction.pendingCount);
    while (nextTickAt <= now) {
      const snap = server.runTick();
      lastSnapAt = Math.max(lastSnapAt, nextTickAt + randInt(rng, 0, 3) * TICK_MS);
      inflight.push({ at: lastSnapAt, snap });
      nextTickAt += TICK_MS;
    }
    const drained = server.backlog === 0 && inflight.length === 0 && prediction.pendingCount === 0;
    if (stepIndex >= opts.steps.length && drained) break;
  }
  return { prediction, server, checks, sent, localJumps, maxPending };
}

/** `count` bitmask ngẫu nhiên trong [0, 15], mỗi mask giữ 1–12 bước liên tiếp. */
export function randomMaskSteps(seed: number, count: number): number[] {
  const rng = createRng(seed);
  const steps: number[] = [];
  for (let i = 0; i < count; i++) {
    const mask = randInt(rng, 0, 15);
    const hold = randInt(rng, 1, 12);
    for (let k = 0; k < hold; k++) steps.push(mask);
  }
  return steps;
}

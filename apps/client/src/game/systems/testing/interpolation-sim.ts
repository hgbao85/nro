// Mô phỏng tất định cho test nội suy (T4.1, P1-43): server tick mỗi 50 ms, snapshot gửi lúc đầu tick + 2 ms, trễ một
// chiều 3 ± 2 ms, client xử lý gói trễ thêm 0–8 ms (chờ luồng JS), ping/pong vào `ClockSync` thật (3 ping dồn sau
// welcome rồi mỗi 2 s), frame mỗi 16,67 ± 2 ms. Gói socket giữ thứ tự (TCP). Tuỳ chọn: TCP nghẽn (mọi gói trong một
// khoảng tới dồn cùng lúc), server khựng (snapshot gửi trong một khoảng dồn tới cùng lúc ở cuối khoảng), snapshot tới
// muộn, một pong lệch tick (đồng hồ sai). Mỗi snapshot được ghi nhận vào đồng hồ vẽ (`noteSnapshot`, D-54) rồi mới đo
// mẫu D-49 cùng `now`, đúng thứ tự của WorldFeed. Chỉ test import file này.
import { TICK_MS, type AnimId, type EntityTuple } from '@dw/shared';
import { ClockSync } from '../../../net/clock-sync';
import { createRng, type Rng } from '../../assets/procedural/prng';
import { RemoteEntityStore } from '../../entities/remote-entity-store';
import { InterpolationSystem, type RemoteRender } from '../interpolation-system';

export interface ServerPose {
  x: number;
  y: number;
  anim: AnimId;
  flags: number;
}

export interface SimEntity {
  readonly eid: number;
  /** Trạng thái server của entity sau tick `tick`. */
  readonly pose: (tick: number) => ServerPose;
  /** Chỉ gửi tuple khi đổi (vắng = không đổi), gửi lại mỗi 20 tick (keyframe, PROTOCOL.md mục 6.4). */
  readonly deltaOnly?: boolean;
}

export interface SimOptions {
  readonly seed: number;
  readonly durationMs: number;
  readonly entities: readonly SimEntity[];
  /** TCP nghẽn: mọi gói tới trong [atMs, atMs + forMs) được giao cùng lúc ở atMs + forMs (thời gian client). */
  readonly stall?: { readonly atMs: number; readonly forMs: number };
  /** Server khựng: snapshot có lúc gửi trong [atMs, atMs + forMs) tới client cùng lúc, liền nhau, ở atMs + forMs. */
  readonly serverStall?: { readonly atMs: number; readonly forMs: number };
  /** Thêm ms vào lúc tới của snapshot `tick` (0 = đúng giờ); TCP giữ thứ tự nên gói sau tới không sớm hơn. */
  readonly lateSnapshots?: (tick: number) => number;
  /** Pong rtt 1 ms có tick lệch `tickShift` (thành mẫu tốt nhất của ClockSync) tới lúc `atMs`. */
  readonly skewedPong?: { readonly atMs: number; readonly tickShift: number };
}

export interface SimRender {
  readonly x: number;
  readonly y: number;
  readonly mode: RemoteRender['mode'];
  readonly discontinuity: boolean;
  readonly serverX: number;
  readonly serverY: number;
  readonly ref: Readonly<RemoteRender>;
}

export interface SimFrame {
  readonly now: number;
  readonly renderTick: number;
  /** Đích của đồng hồ vẽ (`ClockSync.targetTick`, công thức cũ) tại `now`. */
  readonly targetTick: number;
  readonly latestSnapshotTick: number;
  readonly renders: ReadonlyMap<number, SimRender>;
}

export interface SimResult {
  readonly frames: SimFrame[];
  /** (tick − renderTick lúc áp dụng, ngay sau `noteSnapshot`) × 50 ms của mỗi snapshot (A-303, D-49). */
  readonly arrivalDelaysMs: number[];
  /** Cùng mẫu nhưng theo đích (`targetTick`): điều công thức cũ đã đo (chỉ để so sánh, D-54). */
  readonly targetDelaysMs: number[];
  /** Số lần đồng hồ vẽ nhảy tới trần cả lượt. */
  readonly renderJumps: number;
  /** Tick server đầu tiên (spawn). */
  readonly spawnTick: number;
}

export const SIM_CLIENT_START = 1_000;
const EPOCH = 1_700_000_000_000; // giờ server lúc tick 0 bắt đầu
const D = EPOCH + 40 * TICK_MS - SIM_CLIENT_START + 7.3; // giờ server − giờ client (client không biết)
const KEYFRAME_TICKS = 20;

const tickFloatAt = (serverTime: number): number => (serverTime - EPOCH) / TICK_MS;
const round2 = (v: number): number => Math.round(v * 100) / 100;
const uniform = (rng: Rng, lo: number, hi: number): number => lo + (hi - lo) * rng();

/** Lúc (giờ client) server gửi snapshot `tick`: đầu tick + 2 ms; hạn theo đích lệch −1…+11 ms (chiều về của pong). */
export const simSendAt = (tick: number): number => EPOCH + tick * TICK_MS + 2 - D;

/** Lúc tới của snapshot gửi lúc `sent` nếu server khựng giữ nó lại; null nếu không bị giữ. */
function heldUntil(s: SimOptions['serverStall'], sent: number): number | null {
  return s !== undefined && sent >= s.atMs && sent < s.atMs + s.forMs ? s.atMs + s.forMs : null;
}

type SimEvent =
  | { at: number; order: number; kind: 'snapshot'; tick: number; tuples: EntityTuple[] }
  | { at: number; order: number; kind: 'pong'; clientTime: number; serverTime: number; tick: number }
  | { at: number; order: number; kind: 'frame' };

export function runInterpolationSim(o: SimOptions): SimResult {
  const rng = createRng(o.seed);
  const clock = new ClockSync();
  const store = new RemoteEntityStore();
  const interp = new InterpolationSystem(clock);
  const end = SIM_CLIENT_START + o.durationMs;
  const events: SimEvent[] = [];
  let order = 0;
  const deliver = (at: number): number => {
    const s = o.stall;
    return s !== undefined && at >= s.atMs && at < s.atMs + s.forMs ? s.atMs + s.forMs : at;
  };

  const welcomeServerTime = SIM_CLIENT_START - 4 + D;
  clock.resetWithWelcome(
    { serverTime: welcomeServerTime, tick: round2(tickFloatAt(welcomeServerTime)) },
    SIM_CLIENT_START,
  );
  const spawnTick = Math.floor(tickFloatAt(welcomeServerTime));
  const lastSent = new Map<number, { tick: number; pose: ServerPose }>();
  store.spawn({
    tick: spawnTick,
    entities: o.entities.map((e) => {
      const p = e.pose(spawnTick);
      lastSent.set(e.eid, { tick: spawnTick, pose: p });
      return {
        eid: e.eid,
        kind: 'player' as const,
        name: `P${e.eid}`,
        race: 'HUMAN' as const,
        level: 1,
        ...p,
        appearance: { gender: 'MALE' as const, hairStyle: 0, hairColor: 0, outfitColor: 0 },
      };
    }),
  });

  let prevArrival = 0;
  for (let k = spawnTick + 1; EPOCH + k * TICK_MS - D < end; k++) {
    const tuples: EntityTuple[] = [];
    for (const e of o.entities) {
      const p = e.pose(k);
      const last = lastSent.get(e.eid);
      const same =
        last !== undefined &&
        last.pose.x === p.x &&
        last.pose.y === p.y &&
        last.pose.anim === p.anim &&
        last.pose.flags === p.flags;
      if (e.deltaOnly === true && same && last !== undefined && k - last.tick < KEYFRAME_TICKS) continue;
      lastSent.set(e.eid, { tick: k, pose: p });
      tuples.push([e.eid, p.x, p.y, p.anim, p.flags]);
    }
    const sent = simSendAt(k);
    const jitter = uniform(rng, 1, 5) + uniform(rng, 0, 8); // luôn rút để chuỗi ngẫu nhiên không đổi theo tuỳ chọn
    const arrival = heldUntil(o.serverStall, sent) ?? sent + jitter + (o.lateSnapshots?.(k) ?? 0);
    prevArrival = Math.max(prevArrival, arrival);
    events.push({ at: deliver(prevArrival), order: order++, kind: 'snapshot', tick: k, tuples });
  }
  const pingAt = [SIM_CLIENT_START, SIM_CLIENT_START + 300, SIM_CLIENT_START + 600];
  for (let t = SIM_CLIENT_START + 2_600; t < end; t += 2_000) pingAt.push(t);
  for (const t0 of pingAt) {
    const atServer = t0 + uniform(rng, 1, 5);
    const serverTime = atServer + D;
    const at = deliver(atServer + uniform(rng, 1, 5) + uniform(rng, 0, 8));
    events.push({
      at,
      order: order++,
      kind: 'pong',
      clientTime: t0,
      serverTime,
      tick: round2(tickFloatAt(serverTime)),
    });
  }
  const sk = o.skewedPong;
  if (sk !== undefined) {
    const serverTime = sk.atMs - 0.5 + D;
    const tick = round2(tickFloatAt(serverTime) + sk.tickShift);
    events.push({ at: sk.atMs, order: order++, kind: 'pong', clientTime: sk.atMs - 1, serverTime, tick });
  }
  for (let t = SIM_CLIENT_START + 5; t < end; t += 1_000 / 60 + uniform(rng, -2, 2)) {
    events.push({ at: t, order: order++, kind: 'frame' });
  }
  events.sort(
    (a, b) => a.at - b.at || (a.kind === 'frame' ? 1 : 0) - (b.kind === 'frame' ? 1 : 0) || a.order - b.order,
  );

  const frames: SimFrame[] = [];
  const arrivalDelaysMs: number[] = [];
  const targetDelaysMs: number[] = [];
  for (const ev of events) {
    if (ev.kind === 'snapshot') {
      store.applySnapshot(ev.tick, ev.tuples);
      clock.noteSnapshot(ev.tick, ev.at);
      arrivalDelaysMs.push((ev.tick - clock.renderTick(ev.at)) * TICK_MS);
      targetDelaysMs.push((ev.tick - clock.targetTick(ev.at)) * TICK_MS);
    } else if (ev.kind === 'pong') {
      clock.onPong({ clientTime: ev.clientTime, serverTime: ev.serverTime, tick: ev.tick }, ev.at);
    } else {
      interp.update(ev.at, store, store.latestSnapshotTick);
      const renders = new Map<number, SimRender>();
      interp.forEach((r) => renders.set(r.eid, { ...r, ref: r }));
      frames.push({
        now: ev.at,
        renderTick: interp.renderTick,
        targetTick: clock.targetTick(ev.at),
        latestSnapshotTick: store.latestSnapshotTick,
        renders,
      });
    }
  }
  return { frames, arrivalDelaysMs, targetDelaysMs, renderJumps: clock.renderJumps(), spawnTick };
}

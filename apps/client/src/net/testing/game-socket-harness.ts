// Dựng GameSocket với socket giả, hẹn giờ thủ công và auth giả cho các spec của net/ (không mạng, tất định).
import type { MapEnterPayload, SessionWelcomePayload } from '@dw/shared';
import { vi, type Mock } from 'vitest';
import type { RefreshFailureBranch } from '../auth-client';
import { GameSocket, type GameSocketDeps } from '../game-socket';
import type { ConnectionState, GameExit } from '../game-socket-types';
import { FakeGameIo } from './fake-game-io';
import { flushMicrotasks, ManualTimers } from './manual-timers';

export const CHARACTER_ID = '11111111-1111-4111-8111-111111111111';

export const WELCOME: SessionWelcomePayload = {
  protocolVersion: 1,
  serverTime: 1_795_770_000_123,
  tick: 48_211.46,
  tickRate: 20,
  snapshotEveryNTicks: 1,
  resumed: false,
  you: {
    eid: 17,
    characterId: CHARACTER_ID,
    name: 'Lam_Phong',
    race: 'HUMAN',
    level: 1,
    appearance: { gender: 'MALE', hairStyle: 1, hairColor: 2, outfitColor: 0 },
  },
};

export const enterOf = (mapId = 'dawn_village', instanceNo = 1): MapEnterPayload => ({
  mapId,
  instanceId: `${mapId}:${instanceNo}`,
  mapVersion: 1,
  spawn: { x: 336, y: 640, facing: 'right' },
  reason: 'login',
});

export interface Harness {
  readonly socket: GameSocket;
  readonly io: FakeGameIo;
  readonly timers: ManualTimers;
  readonly exits: GameExit[];
  readonly welcomes: SessionWelcomePayload[];
  readonly states: ConnectionState[];
  readonly gates: boolean[];
  readonly auth: {
    getAccessToken: Mock<(o: { minValidityMs: number }) => Promise<string>>;
    refresh: Mock<() => Promise<string>>;
    clearAccessToken: Mock<() => void>;
  };
  readonly onRefreshFailure: Mock<(err: unknown) => RefreshFailureBranch>;
  readonly onVersionMismatch: Mock<() => boolean>;
  readonly onServerShutdownKick: Mock<() => void>;
}

export function createHarness(over: Partial<GameSocketDeps> = {}): Harness {
  const timers = new ManualTimers();
  const exits: GameExit[] = [];
  const welcomes: SessionWelcomePayload[] = [];
  const auth = {
    getAccessToken: vi.fn(async (_o: { minValidityMs: number }) => 'tok-cached'),
    refresh: vi.fn(async () => 'tok-fresh'),
    clearAccessToken: vi.fn(() => undefined),
  };
  const onRefreshFailure = vi.fn((_err: unknown): RefreshFailureBranch => 'transient');
  const onVersionMismatch = vi.fn(() => true);
  const onServerShutdownKick = vi.fn(() => undefined);
  let created: FakeGameIo | null = null;
  const socket = new GameSocket({
    characterId: CHARACTER_ID,
    clientVersion: '0.1.0',
    createSocket: (provider) => {
      created = new FakeGameIo(provider, () => timers.now);
      return created;
    },
    auth,
    onRefreshFailure,
    onVersionMismatch,
    onWelcome: (p) => welcomes.push(p),
    onExit: (exit) => exits.push(exit),
    onServerShutdownKick,
    timers,
    random: () => 0,
    now: () => timers.now,
    devValidate: false,
    ...over,
  });
  if (created === null) throw new Error('GameSocket không tạo socket');
  const states: ConnectionState[] = [];
  const gates: boolean[] = [];
  socket.onConnectionChange((state) => states.push(state));
  socket.onGameplayGate((open) => gates.push(open));
  return {
    socket,
    io: created,
    timers,
    exits,
    welcomes,
    states,
    gates,
    auth,
    onRefreshFailure,
    onVersionMismatch,
    onServerShutdownKick,
  };
}

/** connect → auth → server chấp nhận → `session:welcome` → `map:enter`. */
export async function connectToMap(h: Harness, enter: MapEnterPayload = enterOf()): Promise<void> {
  h.socket.connect();
  await flushMicrotasks();
  h.io.acceptConnect();
  h.io.fire('session:welcome', WELCOME);
  h.io.fire('map:enter', enter);
}

/** Như `connectToMap` rồi `map:ready` được ack `{ ok: true }` (cổng gameplay mở). */
export async function connectActive(h: Harness, enter: MapEnterPayload = enterOf()): Promise<void> {
  await connectToMap(h, enter);
  h.socket.sendMapReady({ mapId: enter.mapId, instanceId: enter.instanceId });
  h.io.lastAck().reply({ ok: true });
}

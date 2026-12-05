// P1-28, P1-29, P1-30 với một người chơi (PROTOCOL.md mục 5.3, 5.12, 6, 7.2; D-35, D-38): snapshot mỗi tick sau
// map:ready, di chuyển theo input đã xử lý, rơi khỏi đáy map → respawn cùng khu (A-214), gói `move:input` thừa trường.
// Ngưỡng thời gian rộng; ngữ nghĩa (thứ tự, payload) được kiểm trước (T2).
import {
  Buttons,
  type ErrorPayload,
  type MapEnterPayload,
  type WorldSnapshot,
  WorldSnapshotStrictSchema,
} from '@dw/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { MetricsService } from '../src/modules/world';
import { connectGame, emitWithAck, errorCodeOfAck, type GameClient, handshakeAuth } from './support/game-client';
import { createPlayableCharacter, type PlayableCharacterOptions } from './support/game-fixtures';
import { createTestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';

const RUN_STEP_PX = 11; // 220 px/s × 0.05 s
let t: TestApp & { baseUrl: string };
let prisma: PrismaService;
const clients: GameClient[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const snapshotsOf = (c: GameClient, fromIndex = 0): WorldSnapshot[] =>
  c.log
    .slice(fromIndex)
    .filter((e) => e.event === 'world:snapshot')
    .map((e) => e.payload as WorldSnapshot);

async function join(opts: PlayableCharacterOptions = {}) {
  const player = await createTestPlayer(prisma, t.config);
  const character = await createPlayableCharacter(prisma, player.accountId, opts);
  const client = connectGame(t.baseUrl, handshakeAuth(player, character.id));
  clients.push(client);
  return { client, characterId: character.id, ...(await client.enterWorld()) };
}

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp(RELAXED_SOCKET_ENV);
  prisma = t.app.get(PrismaService);
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  await t?.close();
});

describe('world:snapshot (PROTOCOL.md mục 5.12, 6)', () => {
  it('sau map:ready: một snapshot mỗi tick chạy, đúng WorldSnapshotStrictSchema, self tại spawn, ackSeq 0', async () => {
    const metrics = t.app.get(MetricsService);
    const { client, enter } = await join();
    const from = client.log.length;
    const skippedBefore = metrics.snapshot().ticks.skipped;
    await sleep(1_500);
    const skipped = metrics.snapshot().ticks.skipped - skippedBefore;
    const snaps = snapshotsOf(client, from);

    expect(snaps.length).toBeGreaterThanOrEqual(5);
    for (const s of snaps) {
      expect(WorldSnapshotStrictSchema.safeParse(s).success).toBe(true);
      expect(s[1]).toBe(0);
      expect(s[2]).toEqual([enter.spawn.x, enter.spawn.y, 0, 0, 2]); // đứng yên trên đất, quay phải
      expect(s[3]).toEqual([]);
    }
    for (let i = 1; i < snaps.length; i += 1) {
      expect((snaps[i]?.[0] ?? 0) - (snaps[i - 1]?.[0] ?? 0)).toBeGreaterThanOrEqual(1);
    }
    const first = snaps[0]?.[0] ?? 0;
    const last = snaps[snaps.length - 1]?.[0] ?? 0;
    expect(snaps.length).toBeGreaterThanOrEqual(last - first + 1 - skipped);
  });
});

describe('di chuyển theo input (P1-28, D-35)', () => {
  it('giữ RIGHT: mỗi input được step đi đúng 11 px, không bao giờ nhiều bước hơn số input', async () => {
    const { client, enter } = await join();
    const from = client.log.length;
    const lastSeq = await client.sendInputs(Buttons.RIGHT, 20, 50);
    const done = (await client.waitFor(
      'world:snapshot',
      (p) => (p as WorldSnapshot)[1] >= lastSeq,
      5_000,
    )) as WorldSnapshot;
    expect(done[1]).toBe(lastSeq);

    const steps = (done[2][0] - enter.spawn.x) / RUN_STEP_PX;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
    expect(steps).toBeLessThanOrEqual(lastSeq);
    expect(steps).toBeGreaterThanOrEqual(Math.floor(lastSeq * 0.75));
    expect(done[2][1]).toBe(enter.spawn.y);

    // Giữa hai snapshot: quãng đường ≤ 11 px × số input mới được ack.
    const snaps = snapshotsOf(client, from).filter((s) => s[1] <= lastSeq);
    for (let i = 1; i < snaps.length; i += 1) {
      const a = snaps[i - 1];
      const b = snaps[i];
      if (a === undefined || b === undefined) continue;
      expect(b[2][0] - a[2][0]).toBeLessThanOrEqual(RUN_STEP_PX * (b[1] - a[1]) + 1e-6);
    }
  });

  it('[seq, buttons, x] → error INVALID_PAYLOAD, vị trí không đổi, seq đó vẫn dùng được', async () => {
    const { client, enter } = await join();
    client.socket.emit('move:input', [1, Buttons.RIGHT, 9_999]);
    const err = (await client.next('error')) as ErrorPayload;
    expect(err).toMatchObject({ code: 'INVALID_PAYLOAD', event: 'move:input' });
    await sleep(300);
    const after = snapshotsOf(client).at(-1);
    expect(after?.[1]).toBe(0);
    expect(after?.[2][0]).toBe(enter.spawn.x);

    client.socket.emit('move:input', [1, Buttons.RIGHT]);
    const acked = (await client.waitFor(
      'world:snapshot',
      (p) => (p as WorldSnapshot)[1] === 1,
      3_000,
    )) as WorldSnapshot;
    expect(acked[2][0]).toBe(enter.spawn.x + RUN_STEP_PX);
  });
});

describe('rơi khỏi đáy map (D-38, A-214)', () => {
  it('windy_meadow x 3630 y 544 đi phải → rơi qua hố → map:enter respawn, cùng khu, spawn default (336, 640)', async () => {
    const { client, enter } = await join({ mapId: 'windy_meadow', x: 3630, y: 544 });
    expect(enter).toMatchObject({ mapId: 'windy_meadow', reason: 'login', spawn: { x: 3630, y: 544 } });
    await client.sendInputs(Buttons.RIGHT, 40, 50);
    const respawn = (await client.waitFor(
      'map:enter',
      (p) => (p as MapEnterPayload).reason === 'respawn',
      6_000,
    )) as MapEnterPayload;
    expect(respawn).toEqual({
      mapId: 'windy_meadow',
      instanceId: enter.instanceId,
      mapVersion: enter.mapVersion,
      spawn: { x: 336, y: 640, facing: 'right' },
      reason: 'respawn',
    });

    const ack = await emitWithAck(client.socket, 'map:ready', { mapId: respawn.mapId, instanceId: respawn.instanceId });
    expect(errorCodeOfAck(ack)).toBe('OK');
    const from = client.log.length;
    await sleep(300);
    const snap = snapshotsOf(client, from).at(-1);
    expect(snap?.[2].slice(0, 2)).toEqual([336, 640]);
  });
});

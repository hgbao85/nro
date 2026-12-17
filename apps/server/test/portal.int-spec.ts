// P1-30 cổng dịch chuyển và chuyển khu (D-38, D-39, PROTOCOL.md mục 5.4, 5.8–5.10, 8.2; ARCHITECTURE.md mục 8.2, 10.1):
// qua cổng (map:enter portal, DB ghi map + spawn mới, người cũ thấy despawn ≤ 1 s theo tick server và giờ nhận, người mới
// thấy spawn sau map:ready, hai map không nhận snapshot/spawn/chat của nhau — NT1-25, QA MP-05, MP-06),
// input lúc LOADING bị bỏ lặng lẽ (D-29), chưa đủ cấp / map đích đầy → đẩy lùi + cảnh báo ≤ 1 lần/giây,
// respawn giữ nguyên khu (A-214), cooldown sau map:enter.
import {
  Buttons,
  type ChatMessagePayload,
  type EntityDespawnPayload,
  type EntitySpawnPayload,
  EntitySpawnPublicSchema,
  type MapEnterPayload,
  type SystemNoticePayload,
  TICK_MS,
  type WorldSnapshot,
} from '@dw/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { MapInstanceManager } from '../src/modules/world/map-instance-manager';
import {
  connectGame,
  emitWithAck,
  errorCodeOfAck,
  type GameClient,
  handshakeAuth,
  tuplesOf,
} from './support/game-client';
import { createPlayableCharacter, type PlayableCharacterOptions } from './support/game-fixtures';
import { withPortalMinLevel } from './support/map-fixtures';
import { createTestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };
const PORTAL_EDGE_X = 3766; // sát mép trái cổng to_windy_meadow (3776 − 10)
const NEAR_PORTAL = { mapId: 'dawn_village', x: 3700, y: 512 } as const;
const AT_PIT = { mapId: 'windy_meadow', x: 3630, y: 544 } as const;
const MEADOW_DEFAULT = { mapId: 'windy_meadow', x: 336, y: 640 } as const;
const clients: GameClient[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isReason = (reason: MapEnterPayload['reason']) => (p: unknown) => (p as MapEnterPayload).reason === reason;
const spawnsEid = (eid: number) => (p: unknown) => (p as EntitySpawnPayload).entities.some((e) => e.eid === eid);
const despawnsEid = (eid: number) => (p: unknown) => (p as EntityDespawnPayload).eids.includes(eid);
const isChat = (text: string) => (p: unknown) => (p as ChatMessagePayload).text === text;
const indexOf = (c: GameClient, event: string, pred: (p: unknown) => boolean = () => true): number =>
  c.log.findIndex((e) => e.event === event && pred(e.payload));
const entriesOf = (c: GameClient, event: string, fromIndex = 0, toIndex = c.log.length) =>
  c.log.slice(fromIndex, toIndex).filter((e) => e.event === event);
const snapshotsOf = (c: GameClient, fromIndex = 0, toIndex = c.log.length): WorldSnapshot[] =>
  entriesOf(c, 'world:snapshot', fromIndex, toIndex).map((e) => e.payload as WorldSnapshot);

/** Từ vị trí `fromIndex` của nhật ký: `c` không nhận tuple snapshot hay `entity:spawn` nào của `eid`. */
function expectNothingOf(c: GameClient, eid: number, fromIndex = 0): void {
  expect(tuplesOf(c, eid, fromIndex)).toEqual([]);
  expect(entriesOf(c, 'entity:spawn', fromIndex).filter((e) => spawnsEid(eid)(e.payload))).toEqual([]);
}

async function join(app: ListeningApp, opts: PlayableCharacterOptions) {
  const prisma = app.app.get(PrismaService);
  const player = await createTestPlayer(prisma, app.config);
  const character = await createPlayableCharacter(prisma, player.accountId, opts);
  const client = connectGame(app.baseUrl, handshakeAuth(player, character.id));
  clients.push(client);
  return { client, characterId: character.id, ...(await client.enterWorld()) };
}

const isWarning = (p: unknown): boolean => (p as SystemNoticePayload).kind === 'warning';

/**
 * Cảnh báo cổng nhận được (bỏ qua thông báo sự kiện/bảo trì của lần kích hoạt đầu, A-203): đúng nội dung `expected`,
 * cách nhau ≥ 1 s (dung sai 50 ms theo giờ nhận).
 */
function expectThrottledNotices(c: GameClient, expected: SystemNoticePayload): number {
  const notices = entriesOf(c, 'system:notice').filter((e) => isWarning(e.payload));
  for (const n of notices) expect(n.payload).toEqual(expected);
  for (let i = 1; i < notices.length; i += 1) {
    expect((notices[i]?.at ?? 0) - (notices[i - 1]?.at ?? 0)).toBeGreaterThanOrEqual(950);
  }
  return notices.length;
}

/** Sau lần đẩy lùi đầu tiên: không snapshot nào cho thấy nhân vật trong cổng; tại mép cổng thì vx = 0. */
function expectPushedBack(c: GameClient): void {
  const first = indexOf(c, 'system:notice', isWarning);
  expect(first).toBeGreaterThanOrEqual(0);
  const snaps = snapshotsOf(c, first);
  expect(snaps.length).toBeGreaterThan(0);
  for (const s of snaps) {
    expect(s[2][0]).toBeLessThanOrEqual(PORTAL_EDGE_X);
    if (s[2][0] === PORTAL_EDGE_X) expect(s[2][2]).toBe(0);
  }
  expect(indexOf(c, 'map:enter', isReason('portal'))).toBe(-1);
}

beforeAll(async () => {
  await resetTestData();
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

describe('qua cổng dawn_village → windy_meadow', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp(RELAXED_SOCKET_ENV);
  });
  afterAll(async () => {
    await t?.close();
  });

  it('map:enter portal, DB ≤ 1 s, B despawn, LOADING bỏ input lặng lẽ, C thấy spawn sau map:ready', async () => {
    const prisma = t.app.get(PrismaService);
    const b = await join(t, { mapId: 'dawn_village', x: 3000, y: 512 });
    const c = await join(t, MEADOW_DEFAULT);
    const a = await join(t, NEAR_PORTAL);
    const aEid = a.welcome.you.eid;
    await b.client.waitFor('entity:spawn', spawnsEid(aEid));

    const lastSeqBeforePortal = await a.client.sendInputs(Buttons.RIGHT, 10, 50);
    const enter = (await a.client.waitFor('map:enter', isReason('portal'), 5_000)) as MapEnterPayload;
    expect(enter).toEqual({
      mapId: 'windy_meadow',
      instanceId: 'windy_meadow:1',
      mapVersion: 1,
      spawn: { x: 208, y: 640, facing: 'right' },
      reason: 'portal',
    });
    const enterIndex = indexOf(a.client, 'map:enter', isReason('portal'));
    const enterAt = a.client.log[enterIndex]?.at ?? 0;
    const ackBefore = snapshotsOf(a.client, 0, enterIndex).at(-1)?.[1] ?? 0;

    const despawn = (await b.client.waitFor('entity:despawn', despawnsEid(aEid))) as EntityDespawnPayload;
    expect(despawn.eids).toContain(aEid);

    // DB nhận map mới + spawn from_dawn_village ngay (updated_at do server ghi, cùng đồng hồ máy).
    const readRow = () =>
      prisma.character.findUniqueOrThrow({
        where: { id: a.characterId },
        select: { mapId: true, posX: true, posY: true, updatedAt: true },
      });
    await waitFor(async () => (await readRow()).mapId === 'windy_meadow', 3_000, 25);
    const row = await readRow();
    expect([row.posX, row.posY]).toEqual([208, 640]);
    expect(row.updatedAt.getTime() - enterAt).toBeLessThanOrEqual(1_000);

    // LOADING: input đang bay bị bỏ lặng lẽ (không error, không snapshot, không ack), C chưa thấy A.
    await a.client.sendInputs(Buttons.LEFT, 3, 20);
    await sleep(300);
    expect(entriesOf(a.client, 'error')).toEqual([]);
    expect(snapshotsOf(a.client, enterIndex + 1)).toEqual([]);
    expect(indexOf(c.client, 'entity:spawn', spawnsEid(aEid))).toBe(-1);

    const readyIndex = a.client.log.length;
    const ack = await emitWithAck(a.client.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
    expect(errorCodeOfAck(ack)).toBe('OK');
    const seen = (await c.client.waitFor('entity:spawn', spawnsEid(aEid))) as EntitySpawnPayload;
    const aPublic = seen.entities.find((e) => e.eid === aEid);
    expect(EntitySpawnPublicSchema.safeParse(aPublic).success).toBe(true);
    expect(aPublic).toMatchObject({ x: 208, y: 640, name: a.welcome.you.name });

    // Snapshot đầu sau kích hoạt: ackSeq chưa vượt seq cuối gửi trước cổng (input lúc LOADING không được xử lý).
    await waitFor(async () => snapshotsOf(a.client, readyIndex).length > 0, 3_000, 20);
    const firstAfter = snapshotsOf(a.client, readyIndex)[0];
    expect(firstAfter?.[1]).toBeGreaterThanOrEqual(ackBefore);
    expect(firstAfter?.[1]).toBeLessThanOrEqual(lastSeqBeforePortal);
    expect(firstAfter?.[2].slice(0, 2)).toEqual([208, 640]);

    // NT1-25 "biến mất ≤ 1 s" (QA MP-05, mục 5.6.1): theo tick server, A chạm cổng ở tick ngay sau snapshot cuối của A ở
    // map cũ, B nhận despawn ngay trước snapshot của tick server gửi nó; theo giờ nhận: cùng đồng hồ tiến trình test.
    const touchTick = (snapshotsOf(a.client, 0, enterIndex).at(-1)?.[0] ?? Number.NaN) + 1;
    const despawnIndex = indexOf(b.client, 'entity:despawn', despawnsEid(aEid));
    await waitFor(async () => snapshotsOf(b.client, despawnIndex).length > 0, 3_000, 20);
    const despawnTicks = (snapshotsOf(b.client, despawnIndex)[0]?.[0] ?? Number.NaN) - touchTick;
    const despawnWallMs = (b.client.log[despawnIndex]?.at ?? Number.NaN) - enterAt;
    console.info(`[chẩn đoán] NT1-25 despawn ${despawnTicks * TICK_MS} ms tick server / ${despawnWallMs} ms giờ nhận`);
    expect(despawnTicks).toBeGreaterThanOrEqual(0);
    expect(despawnTicks * TICK_MS).toBeLessThanOrEqual(1_000);
    expect(despawnWallMs).toBeLessThanOrEqual(1_000);

    // NT1-25 cách ly room (QA MP-06): cả hai map có người chạy và chat; không client nào nhận snapshot/spawn/chat của
    // map kia (B không còn tuple nào của A sau despawn). Đối chứng: A ở map mới nhận chat và tuple của C.
    const bEid = b.welcome.you.eid;
    const cEid = c.welcome.you.eid;
    await Promise.all([
      a.client.sendInputs(Buttons.RIGHT, 10, 50),
      b.client.sendInputs(Buttons.LEFT, 10, 50),
      c.client.sendInputs(Buttons.LEFT, 10, 50),
    ]);
    expect(await c.client.sendChat('tin khu hai')).toEqual({ ok: true });
    expect(await b.client.sendChat('tin khu mot')).toEqual({ ok: true });
    await a.client.waitFor('chat:message', isChat('tin khu hai'));
    await b.client.waitFor('chat:message', isChat('tin khu mot'));
    await sleep(300);
    expect(tuplesOf(a.client, cEid, readyIndex).length).toBeGreaterThan(0);
    expectNothingOf(b.client, aEid, despawnIndex + 1);
    expectNothingOf(b.client, cEid);
    expectNothingOf(c.client, bEid);
    expectNothingOf(a.client, bEid, enterIndex);
    expect(indexOf(b.client, 'chat:message', isChat('tin khu hai'))).toBe(-1);
    expect(indexOf(c.client, 'chat:message', isChat('tin khu mot'))).toBe(-1);
    expect(indexOf(a.client, 'chat:message', isChat('tin khu mot'))).toBe(-1);
  });

  it('cooldown: cổng không chuyển trước PORTAL_COOLDOWN_MS kể từ map:enter', async () => {
    const a = await join(t, { mapId: 'windy_meadow', x: 80, y: 640 });
    const loginAt = a.client.log[indexOf(a.client, 'map:enter')]?.at ?? 0;
    await a.client.sendInputs(Buttons.LEFT, 30, 50);
    await a.client.waitFor('map:enter', isReason('portal'), 5_000);
    const portalAt = a.client.log[indexOf(a.client, 'map:enter', isReason('portal'))]?.at ?? 0;
    expect(portalAt - loginAt).toBeGreaterThanOrEqual(950);
  });
});

describe('chưa đủ cấp (minLevel 10)', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp(RELAXED_SOCKET_ENV, { mapSources: withPortalMinLevel('to_windy_meadow', 10) });
  });
  afterAll(async () => {
    await t?.close();
  });

  it('đẩy lùi ra ngoài cổng, vx 0, cảnh báo "Cần đạt cấp 10 để vào Đồng Cỏ Gió" ≤ 1 lần/giây', async () => {
    const a = await join(t, NEAR_PORTAL);
    await a.client.sendInputs(Buttons.RIGHT, 50, 50);
    await sleep(200);
    const count = expectThrottledNotices(a.client, {
      kind: 'warning',
      text: 'Cần đạt cấp 10 để vào Đồng Cỏ Gió',
      ttlMs: 4_000,
    });
    expect(count).toBeGreaterThanOrEqual(1);
    expect(count).toBeLessThanOrEqual(3);
    expectPushedBack(a.client);
  });
});

describe('map đích đầy (MAP_INSTANCE_CAPACITY=1, MAX_INSTANCES_PER_MAP=1)', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp({ ...RELAXED_SOCKET_ENV, MAP_INSTANCE_CAPACITY: '1', MAX_INSTANCES_PER_MAP: '1' });
  });
  afterAll(async () => {
    await t?.close();
  });

  it('đẩy lùi + "Đồng Cỏ Gió đang đầy, hãy thử lại sau", windy_meadow không bao giờ quá 1 người', async () => {
    await join(t, MEADOW_DEFAULT);
    const a = await join(t, NEAR_PORTAL);
    const manager = t.app.get(MapInstanceManager);
    let maxMeadow = 0;
    const watch = setInterval(() => {
      maxMeadow = Math.max(maxMeadow, manager.get('windy_meadow:1')?.occupancy ?? 0);
    }, 10);
    try {
      await a.client.sendInputs(Buttons.RIGHT, 30, 50);
      await sleep(200);
    } finally {
      clearInterval(watch);
    }
    const count = expectThrottledNotices(a.client, {
      kind: 'warning',
      text: 'Đồng Cỏ Gió đang đầy, hãy thử lại sau',
      ttlMs: 4_000,
    });
    expect(count).toBeGreaterThanOrEqual(1);
    expectPushedBack(a.client);
    expect(maxMeadow).toBe(1);
    expect(manager.get('windy_meadow:2')).toBeUndefined();
  });
});

describe('respawn giữ khu (MAP_INSTANCE_CAPACITY=1, MAX_INSTANCES_PER_MAP=2; A-214)', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp({ ...RELAXED_SOCKET_ENV, MAP_INSTANCE_CAPACITY: '1', MAX_INSTANCES_PER_MAP: '2' });
  });
  afterAll(async () => {
    await t?.close();
  });

  it('A ở windy_meadow:1, B ở windy_meadow:2 rơi qua hố → map:enter respawn với instanceId windy_meadow:2', async () => {
    const a = await join(t, MEADOW_DEFAULT);
    expect(a.enter.instanceId).toBe('windy_meadow:1');
    const b = await join(t, AT_PIT);
    expect(b.enter.instanceId).toBe('windy_meadow:2');
    await b.client.sendInputs(Buttons.RIGHT, 40, 50);
    const respawn = (await b.client.waitFor('map:enter', isReason('respawn'), 6_000)) as MapEnterPayload;
    expect(respawn).toEqual({
      mapId: 'windy_meadow',
      instanceId: 'windy_meadow:2',
      mapVersion: b.enter.mapVersion,
      spawn: { x: 336, y: 640, facing: 'right' },
      reason: 'respawn',
    });
  });
});

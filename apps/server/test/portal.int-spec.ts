// P1-30 cổng dịch chuyển và chuyển khu (D-38, D-39, PROTOCOL.md mục 5.4, 5.8–5.10, 8.2; ARCHITECTURE.md mục 8.2, 10.1):
// qua cổng (map:enter portal, DB ghi map + spawn mới, người cũ thấy despawn, người mới thấy spawn sau map:ready),
// input lúc LOADING bị bỏ lặng lẽ (D-29), chưa đủ cấp / map đích đầy → đẩy lùi + cảnh báo ≤ 1 lần/giây,
// respawn giữ nguyên khu (A-214), cooldown sau map:enter.
import {
  Buttons,
  type EntityDespawnPayload,
  type EntitySpawnPayload,
  EntitySpawnPublicSchema,
  type MapEnterPayload,
  type SystemNoticePayload,
  type WorldSnapshot,
} from '@dw/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { MapInstanceManager } from '../src/modules/world/map-instance-manager';
import { connectGame, emitWithAck, errorCodeOfAck, type GameClient, handshakeAuth } from './support/game-client';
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
const indexOf = (c: GameClient, event: string, pred: (p: unknown) => boolean = () => true): number =>
  c.log.findIndex((e) => e.event === event && pred(e.payload));
const entriesOf = (c: GameClient, event: string, fromIndex = 0, toIndex = c.log.length) =>
  c.log.slice(fromIndex, toIndex).filter((e) => e.event === event);
const snapshotsOf = (c: GameClient, fromIndex = 0, toIndex = c.log.length): WorldSnapshot[] =>
  entriesOf(c, 'world:snapshot', fromIndex, toIndex).map((e) => e.payload as WorldSnapshot);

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

    const despawn = (await b.client.waitFor('entity:despawn', (p) =>
      (p as EntityDespawnPayload).eids.includes(aEid),
    )) as EntityDespawnPayload;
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

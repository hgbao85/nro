// Người quan sát (P1-29, P1-43 phần server; NT1-24, NT1-26; D-09, D-32; PROTOCOL.md mục 5.12, 6):
// - tuple của A trong snapshot người khác mang `anim` = `deriveAnim` trạng thái server của A ở cùng tick và cờ
//   FACING_LEFT/GROUNDED đúng trạng thái đó; FACING_LEFT theo input ngang cuối cùng server đã xử lý (ackSeq);
// - vùng đệm AOI: khoảng cách dao động trong (bán kính, bán kính + AOI_HYSTERESIS_PX] không sinh spawn/despawn thừa;
// - bán kính đọc từ env (`AOI_RADIUS_X=600`): vào tầm khi |dx| ≤ 600, ra tầm khi |dx| > 800.
// Trạng thái server của A đọc từ self tuple trong snapshot của chính A ở cùng tick (một nguồn sự thật).
import {
  AnimId,
  Buttons,
  createPlayerState,
  deriveAnim,
  type EntityDespawnPayload,
  EntityFlags,
  type EntitySpawnPayload,
  type EntityTuple,
  type SelfTuple,
  withServerKinematics,
  type WorldSnapshot,
} from '@dw/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { connectGame, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { createPlayableCharacter, type PlayableCharacterOptions } from './support/game-fixtures';
import { createTestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };
const OBSERVER_X = 400;
const GROUND_Y = 512;
const HYSTERESIS_PX = 200; // AOI_HYSTERESIS_PX mặc định (D-09)
const clients: GameClient[] = [];

const snapshotsOf = (c: GameClient, fromIndex = 0): WorldSnapshot[] =>
  c.log
    .slice(fromIndex)
    .filter((e) => e.event === 'world:snapshot')
    .map((e) => e.payload as WorldSnapshot);
const spawnsEid = (eid: number) => (p: unknown) => (p as EntitySpawnPayload).entities.some((e) => e.eid === eid);
const despawnsEid = (eid: number) => (p: unknown) => (p as EntityDespawnPayload).eids.includes(eid);
const countOf = (c: GameClient, event: string, pred: (p: unknown) => boolean, fromIndex = 0): number =>
  c.log.slice(fromIndex).filter((e) => e.event === event && pred(e.payload)).length;

/** Anim server suy ra từ self tuple; ở đỉnh nhảy (|vy| < 0,01 sau làm tròn) chấp nhận cả JUMP lẫn FALL. */
function animsFromSelf(self: SelfTuple): number[] {
  const [x, y, vx, vy, flags] = self;
  const derived = deriveAnim(withServerKinematics(createPlayerState(x, y), x, y, vx, vy, flags));
  const airborne = (flags & EntityFlags.GROUNDED) === 0;
  return airborne && Math.abs(vy) < 0.01 ? [AnimId.JUMP, AnimId.FALL] : [derived];
}

/** Hướng mặt theo input ngang cuối cùng có seq ≤ `ackSeq` (null = chưa có input ngang nào). */
function facingLeftAfter(sent: ReadonlyMap<number, number>, ackSeq: number): boolean | null {
  for (let seq = ackSeq; seq >= 1; seq -= 1) {
    const b = sent.get(seq);
    if (b === undefined) continue;
    const left = (b & Buttons.LEFT) !== 0;
    const right = (b & Buttons.RIGHT) !== 0;
    if (left !== right) return left;
  }
  return null;
}

async function join(app: ListeningApp, opts: PlayableCharacterOptions) {
  const prisma = app.app.get(PrismaService);
  const player = await createTestPlayer(prisma, app.config);
  const character = await createPlayableCharacter(prisma, player.accountId, { facing: 'RIGHT', ...opts });
  const client = connectGame(app.baseUrl, handshakeAuth(player, character.id));
  clients.push(client);
  return { client, characterId: character.id, ...(await client.enterWorld()) };
}

/** x của chính `c` ở snapshot gần nhất có tick < `tick`, và ở snapshot đầu tiên có tick ≥ `tick`. */
function selfXAround(c: GameClient, tick: number): { before: number | undefined; atOrAfter: number | undefined } {
  const snaps = snapshotsOf(c);
  return {
    before: snaps.filter((s) => s[0] < tick).at(-1)?.[2][0],
    atOrAfter: snaps.find((s) => s[0] >= tick)?.[2][0],
  };
}

beforeAll(async () => {
  await resetTestData();
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});

describe('AOI mặc định (1000 px, đệm 200 px)', () => {
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp(RELAXED_SOCKET_ENV);
  });
  afterAll(async () => {
    await t?.close();
  });

  it('NT1-24: anim và FACING_LEFT của A trong tuple của B khớp trạng thái server của A ở cùng tick', async () => {
    const b = await join(t, { mapId: 'dawn_village', x: OBSERVER_X, y: GROUND_Y });
    const a = await join(t, { mapId: 'dawn_village', x: OBSERVER_X + 300, y: GROUND_Y });
    const aEid = a.welcome.you.eid;
    await b.client.waitFor('entity:spawn', spawnsEid(aEid));
    const sent = new Map<number, number>();
    const sendSlowly = async (buttons: number, count: number): Promise<void> => {
      for (let i = 0; i < count; i += 1) {
        sent.set(await a.client.sendInputs(buttons, 1, 0), buttons);
        await sleep(50);
      }
    };
    const fromB = b.client.log.length;
    await sleep(300); // đứng yên
    await sendSlowly(Buttons.RIGHT, 12); // chạy
    await sendSlowly(Buttons.RIGHT | Buttons.WALK, 12); // đi bộ
    await sendSlowly(Buttons.RIGHT | Buttons.JUMP, 4); // nhảy
    await sendSlowly(0, 24); // rơi rồi đứng
    await sendSlowly(Buttons.LEFT, 8); // quay trái, chạy
    await sendSlowly(0, 8); // đứng yên, vẫn quay trái
    await sleep(300);

    const selfByTick = new Map<number, WorldSnapshot>();
    for (const s of snapshotsOf(a.client)) selfByTick.set(s[0], s);
    const pairs: Array<{ tick: number; tuple: EntityTuple; mine: WorldSnapshot }> = [];
    for (const s of snapshotsOf(b.client, fromB)) {
      const tuple = s[3].find((x) => x[0] === aEid);
      const mine = selfByTick.get(s[0]);
      if (tuple !== undefined && mine !== undefined) pairs.push({ tick: s[0], tuple, mine });
    }
    expect(pairs.length).toBeGreaterThan(30);
    const seenAnims = new Set<number>();
    for (const { tick, tuple, mine } of pairs) {
      const [, x, y, anim, flags] = tuple;
      const self = mine[2];
      const context = `tick ${tick}: tuple ${JSON.stringify(tuple)} self ${JSON.stringify(self)}`;
      expect(Math.abs(x - self[0]), context).toBeLessThanOrEqual(0.5);
      expect(Math.abs(y - self[1]), context).toBeLessThanOrEqual(0.5);
      expect(animsFromSelf(self), context).toContain(anim);
      expect(flags & (EntityFlags.FACING_LEFT | EntityFlags.GROUNDED), context).toBe(
        self[4] & (EntityFlags.FACING_LEFT | EntityFlags.GROUNDED),
      );
      expect(flags & EntityFlags.LINKDEAD, context).toBe(0);
      const expectedLeft = facingLeftAfter(sent, mine[1]) ?? false;
      expect((flags & EntityFlags.FACING_LEFT) !== 0, context).toBe(expectedLeft);
      seenAnims.add(anim);
    }
    expect([...seenAnims].sort()).toEqual([AnimId.IDLE, AnimId.WALK, AnimId.RUN, AnimId.JUMP, AnimId.FALL].sort());
    const last = pairs.at(-1);
    expect((last?.tuple[4] ?? 0) & EntityFlags.FACING_LEFT).toBe(EntityFlags.FACING_LEFT);
  }, 30_000);

  it('NT1-26: khoảng cách dao động 1050–1150 px trong 5 s sau khi thấy nhau → không spawn/despawn thừa', async () => {
    const a = await join(t, { mapId: 'dawn_village', x: OBSERVER_X, y: GROUND_Y });
    const b = await join(t, { mapId: 'dawn_village', x: OBSERVER_X + 990, y: GROUND_Y });
    const aEid = a.welcome.you.eid;
    const bEid = b.welcome.you.eid;
    await a.client.waitFor('entity:spawn', spawnsEid(bEid));
    await b.client.waitFor('entity:spawn', spawnsEid(aEid));
    const dxNow = (): number => (snapshotsOf(b.client).at(-1)?.[2][0] ?? 0) - OBSERVER_X;

    // Ra vùng đệm (đi bộ 110 px/s), rồi giữ khoảng cách trong 1050–1150 bằng vòng điều khiển theo self snapshot.
    while (dxNow() < 1_080) {
      await b.client.sendInputs(Buttons.RIGHT | Buttons.WALK, 1, 0);
      await sleep(50);
    }
    const fromA = a.client.log.length;
    const fromB = b.client.log.length;
    let direction: number = Buttons.LEFT;
    const until = Date.now() + 5_000;
    while (Date.now() < until) {
      const dx = dxNow();
      if (dx >= 1_120) direction = Buttons.LEFT;
      else if (dx <= 1_080) direction = Buttons.RIGHT;
      await b.client.sendInputs(direction | Buttons.WALK, 1, 0);
      await sleep(50);
    }
    await b.client.sendInputs(0, 4, 50);
    await sleep(300);

    const dxs = snapshotsOf(b.client, fromB).map((s) => s[2][0] - OBSERVER_X);
    expect(dxs.length).toBeGreaterThan(50);
    expect(Math.min(...dxs)).toBeGreaterThanOrEqual(1_050);
    expect(Math.max(...dxs)).toBeLessThanOrEqual(1_150);
    expect(Math.min(...dxs)).toBeLessThanOrEqual(1_085); // đã thật sự dao động
    expect(Math.max(...dxs)).toBeGreaterThanOrEqual(1_115);
    expect(countOf(a.client, 'entity:spawn', spawnsEid(bEid), fromA)).toBe(0);
    expect(countOf(a.client, 'entity:despawn', despawnsEid(bEid), fromA)).toBe(0);
    expect(countOf(b.client, 'entity:spawn', spawnsEid(aEid), fromB)).toBe(0);
    expect(countOf(b.client, 'entity:despawn', despawnsEid(aEid), fromB)).toBe(0);
    expect(countOf(a.client, 'entity:spawn', spawnsEid(bEid))).toBe(1);
    expect(countOf(b.client, 'entity:spawn', spawnsEid(aEid))).toBe(1);
    // A vẫn nhận tuple của B trong suốt lúc dao động (vẫn trong tầm).
    const tuplesOfB = snapshotsOf(a.client, fromA).filter((s) => s[3].some((x) => x[0] === bEid));
    expect(tuplesOfB.length).toBeGreaterThan(50);
  }, 30_000);
});

describe('AOI_RADIUS_X=600 (env, D-09)', () => {
  const RADIUS = 600;
  let t: ListeningApp;
  beforeAll(async () => {
    t = await listenTestApp({ ...RELAXED_SOCKET_ENV, AOI_RADIUS_X: String(RADIUS) });
  });
  afterAll(async () => {
    await t?.close();
  });

  it('vào tầm khi |dx| ≤ 600, ra tầm khi |dx| > 600 + AOI_HYSTERESIS_PX', async () => {
    const a = await join(t, { mapId: 'dawn_village', x: OBSERVER_X, y: GROUND_Y });
    const b = await join(t, { mapId: 'dawn_village', x: OBSERVER_X + 900, y: GROUND_Y });
    const bEid = b.welcome.you.eid;
    await sleep(300);
    expect(countOf(a.client, 'entity:spawn', spawnsEid(bEid))).toBe(0);

    await b.client.sendInputs(Buttons.LEFT, 30, 50);
    const spawn = (await a.client.waitFor('entity:spawn', spawnsEid(bEid), 5_000)) as EntitySpawnPayload;
    const bAtSpawn = spawn.entities.find((e) => e.eid === bEid);
    expect(Math.abs((bAtSpawn?.x ?? 0) - OBSERVER_X)).toBeLessThanOrEqual(RADIUS);
    await waitFor(async () => selfXAround(b.client, spawn.tick).atOrAfter !== undefined, 3_000, 20);
    const enterAround = selfXAround(b.client, spawn.tick);
    expect((enterAround.before ?? 0) - OBSERVER_X).toBeGreaterThan(RADIUS);
    expect((enterAround.atOrAfter ?? 0) - OBSERVER_X).toBeLessThanOrEqual(RADIUS);

    await b.client.sendInputs(Buttons.RIGHT, 30, 50);
    await a.client.waitFor('entity:despawn', despawnsEid(bEid), 5_000);
    const despawnIndex = a.client.log.findIndex((e) => e.event === 'entity:despawn' && despawnsEid(bEid)(e.payload));
    await waitFor(async () => snapshotsOf(a.client, despawnIndex).length > 0, 3_000, 20);
    const despawnTick = snapshotsOf(a.client, despawnIndex)[0]?.[0] ?? 0;
    await waitFor(async () => selfXAround(b.client, despawnTick).atOrAfter !== undefined, 3_000, 20);
    const leaveAround = selfXAround(b.client, despawnTick);
    expect((leaveAround.before ?? 0) - OBSERVER_X).toBeLessThanOrEqual(RADIUS + HYSTERESIS_PX);
    expect((leaveAround.atOrAfter ?? 0) - OBSERVER_X).toBeGreaterThan(RADIUS + HYSTERESIS_PX);
  }, 30_000);
});

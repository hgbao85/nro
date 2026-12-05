// P1-29 nhiều người chơi (D-09, D-32, D-44; PROTOCOL.md mục 5.9, 5.10, 6; ARCHITECTURE.md mục 10.2):
// hai người cùng khu thấy nhau qua `entity:spawn` chỉ gồm trường công khai; vào tầm đúng |dx| ≤ 1000, ra tầm khi
// |dx| > 1200 (so bằng vị trí do chính server gửi cho người di chuyển ở cùng tick); khoá đăng nhập tạm thời không
// ngắt socket đang chơi (D-44, NT1-08 phần socket).
import {
  Buttons,
  type EntityDespawnPayload,
  type EntitySpawnPayload,
  EntitySpawnPublicSchema,
  PROTOCOL_VERSION,
  type WorldSnapshot,
} from '@dw/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { errorCodeOf, login, newUser, registered, RELAXED_AUTH_ENV } from './support/auth-http';
import { connectGame, type GameClient, handshakeAuth } from './support/game-client';
import { createPlayableCharacter, type PlayableCharacterOptions } from './support/game-fixtures';
import { createTestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

const AOI_ENTER_PX = 1000;
const AOI_LEAVE_PX = 1200;
const OBSERVER_X = 400;
let t: TestApp & { baseUrl: string };
let prisma: PrismaService;
const clients: GameClient[] = [];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const spawnsEid = (eid: number) => (p: unknown) => (p as EntitySpawnPayload).entities.some((e) => e.eid === eid);
const despawnsEid = (eid: number) => (p: unknown) => (p as EntityDespawnPayload).eids.includes(eid);
const snapshotsOf = (c: GameClient, fromIndex = 0): WorldSnapshot[] =>
  c.log
    .slice(fromIndex)
    .filter((e) => e.event === 'world:snapshot')
    .map((e) => e.payload as WorldSnapshot);
/** Vị trí x do server gửi cho chính người đó (self) ở snapshot gần nhất có tick < `tick`, và đầu tiên có tick ≥ `tick`. */
function selfXAround(c: GameClient, tick: number): { before: number | undefined; atOrAfter: number | undefined } {
  const snaps = snapshotsOf(c);
  return {
    before: snaps.filter((s) => s[0] < tick).at(-1)?.[2][0],
    atOrAfter: snaps.find((s) => s[0] >= tick)?.[2][0],
  };
}

async function join(opts: PlayableCharacterOptions) {
  const player = await createTestPlayer(prisma, t.config);
  const character = await createPlayableCharacter(prisma, player.accountId, opts);
  const client = connectGame(t.baseUrl, handshakeAuth(player, character.id));
  clients.push(client);
  return { client, characterId: character.id, ...(await client.enterWorld()) };
}

beforeAll(async () => {
  await resetTestData();
  t = await listenTestApp({ ...RELAXED_AUTH_ENV, ...RELAXED_SOCKET_ENV });
  prisma = t.app.get(PrismaService);
});
afterEach(() => {
  for (const c of clients.splice(0)) c.close();
});
afterAll(async () => {
  await t?.close();
});

describe('hai người cùng khu (D-32)', () => {
  it('mỗi người nhận entity:spawn của người kia, chỉ trường công khai, không bao giờ của chính mình', async () => {
    const a = await join({ mapId: 'dawn_village', x: 400, y: 512 });
    const b = await join({ mapId: 'dawn_village', x: 600, y: 512 });
    const aSeesB = (await a.client.waitFor('entity:spawn', spawnsEid(b.welcome.you.eid))) as EntitySpawnPayload;
    const bSeesA = (await b.client.waitFor('entity:spawn', spawnsEid(a.welcome.you.eid))) as EntitySpawnPayload;
    for (const [payload, other] of [
      [aSeesB, b],
      [bSeesA, a],
    ] as const) {
      for (const e of payload.entities) expect(EntitySpawnPublicSchema.safeParse(e).success).toBe(true);
      const seen = payload.entities.find((e) => e.eid === other.welcome.you.eid);
      expect(seen).toMatchObject({
        kind: 'player',
        name: other.welcome.you.name,
        race: other.welcome.you.race,
        level: other.welcome.you.level,
        appearance: other.welcome.you.appearance,
        x: other.enter.spawn.x,
        y: other.enter.spawn.y,
      });
      expect(JSON.stringify(payload)).not.toContain(other.characterId);
    }
    for (const c of [a, b]) {
      const own = c.client.log
        .filter((e) => e.event === 'entity:spawn')
        .flatMap((e) => (e.payload as EntitySpawnPayload).entities.map((x) => x.eid));
      expect(own).not.toContain(c.welcome.you.eid);
      for (const s of snapshotsOf(c.client)) expect(s[3].map((x) => x[0])).not.toContain(c.welcome.you.eid);
    }
  });
});

describe('vào/ra tầm nhìn theo khoảng cách (D-09, hysteresis 200 px)', () => {
  it('cách 1400 px: không thấy; đi lại gần → spawn khi |dx| ≤ 1000; đi xa → despawn khi |dx| > 1200', async () => {
    const a = await join({ mapId: 'dawn_village', x: OBSERVER_X, y: 512 });
    const b = await join({ mapId: 'dawn_village', x: OBSERVER_X + 1400, y: 512 });
    const bEid = b.welcome.you.eid;
    await sleep(300);
    expect(a.client.log.some((e) => e.event === 'entity:spawn' && spawnsEid(bEid)(e.payload))).toBe(false);

    // B đi trái tới khi vào tầm của A.
    await b.client.sendInputs(Buttons.LEFT, 45, 50);
    const spawn = (await a.client.waitFor('entity:spawn', spawnsEid(bEid), 5_000)) as EntitySpawnPayload;
    const bAtSpawn = spawn.entities.find((e) => e.eid === bEid);
    expect(EntitySpawnPublicSchema.safeParse(bAtSpawn).success).toBe(true);
    expect(Math.abs((bAtSpawn?.x ?? 0) - OBSERVER_X)).toBeLessThanOrEqual(AOI_ENTER_PX);
    await waitFor(async () => selfXAround(b.client, spawn.tick).atOrAfter !== undefined, 3_000, 20);
    const enterAround = selfXAround(b.client, spawn.tick);
    expect((enterAround.before ?? 0) - OBSERVER_X).toBeGreaterThan(AOI_ENTER_PX);
    expect((enterAround.atOrAfter ?? 0) - OBSERVER_X).toBeLessThanOrEqual(AOI_ENTER_PX);

    // B đi phải tới khi ra khỏi tầm (vùng đệm 200 px).
    await b.client.sendInputs(Buttons.RIGHT, 40, 50);
    await a.client.waitFor('entity:despawn', despawnsEid(bEid), 5_000);
    const despawnIndex = a.client.log.findIndex((e) => e.event === 'entity:despawn' && despawnsEid(bEid)(e.payload));
    await waitFor(async () => snapshotsOf(a.client, despawnIndex).length > 0, 3_000, 20);
    const despawnTick = snapshotsOf(a.client, despawnIndex)[0]?.[0] ?? 0; // cùng tick với despawn (mục 2.7)
    await waitFor(async () => selfXAround(b.client, despawnTick).atOrAfter !== undefined, 3_000, 20);
    const leaveAround = selfXAround(b.client, despawnTick);
    expect((leaveAround.before ?? 0) - OBSERVER_X).toBeLessThanOrEqual(AOI_LEAVE_PX);
    expect((leaveAround.atOrAfter ?? 0) - OBSERVER_X).toBeGreaterThan(AOI_LEAVE_PX);
    // Sau despawn, snapshot của A không còn mang B.
    for (const s of snapshotsOf(a.client, despawnIndex)) expect(s[3].map((x) => x[0])).not.toContain(bEid);
  });
});

describe('khoá đăng nhập tạm thời không ngắt socket (D-44)', () => {
  it('5 lần sai mật khẩu (rồi 429) trong lúc đang chơi: vẫn kết nối, vẫn nhận world:snapshot 2 s, không kicked', async () => {
    const reg = await registered(t.app, newUser('mp'));
    const character = await createPlayableCharacter(prisma, reg.accountId);
    const client = connectGame(t.baseUrl, {
      token: reg.accessToken,
      characterId: character.id,
      protocolVersion: PROTOCOL_VERSION,
      clientVersion: '0.1.0',
    });
    clients.push(client);
    await client.enterWorld();

    for (let i = 0; i < 5; i += 1) {
      const res = await login(t.app, reg.user.username, 'definitely-wrong-pw');
      expect([res.status, errorCodeOf(res)]).toEqual([401, 'INVALID_CREDENTIALS']);
    }
    const locked = await login(t.app, reg.user.username);
    expect([locked.status, errorCodeOf(locked)]).toEqual([429, 'TOO_MANY_ATTEMPTS']);

    const from = client.log.length;
    await sleep(2_000);
    expect(client.socket.connected).toBe(true);
    expect(client.log.some((e) => e.event === 'kicked')).toBe(false);
    const snaps = snapshotsOf(client, from);
    expect(snaps.length).toBeGreaterThanOrEqual(10);
    const ticks = snaps.map((s) => s[0]);
    expect(ticks).toEqual([...ticks].sort((x, y) => x - y));
  });
});

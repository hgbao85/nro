// P1-33 / NT1-31 trên server thật chạy làm tiến trình con (D-02; ARCHITECTURE.md mục 8.6; AR-26; A-297, A-298, A-301):
// - sập (`child.kill('SIGKILL')` ≈ `taskkill /F`): DB lệch RAM tối đa một chu kỳ autosave (10 s × 220 px/s), khởi động
//   lại không có LOGGED_IN_ELSEWHERE giả, nối lại là đăng nhập mới tại dòng DB;
// - tắt êm (SIGINT qua IPC ≈ Ctrl+C): báo tắt server → bản chép kênh system → kicked SERVER_SHUTDOWN, thoát mã 0
//   < 15 s, đủ log `shutdown.*`, DB khớp vị trí cuối (≤ 1 tile), khởi động lại vào đúng chỗ và thấy nhau;
// - tắt êm khi PostgreSQL chết (D-52; server con đi qua TcpProxy, `proxy.stop()` cắt DB mà không dừng container dùng
//   chung): vẫn báo + kicked SERVER_SHUTDOWN, log error từng nhân vật chưa lưu, thoát mã 1 < 15 s, DB giữ bản cũ.
// Cần bản build mới (`assertServerBuildFresh` báo đúng lệnh build). `DW_REPEAT` lặp mỗi ca (T6.3).
import {
  Buttons,
  type EntitySpawnPayload,
  type KickedPayload,
  type SystemNoticePayload,
  type WorldSnapshot,
} from '@dw/shared';
import { PrismaClient } from '@prisma/client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { withPrismaEnvGuard } from '../src/infra/prisma/prisma-dotenv-guard';
import { SHUTDOWN_NOTICE } from '../src/modules/session';
import { connectGame, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { type PlayableCharacterOptions, playerWithCharacter } from './support/game-fixtures';
import type { TestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { assertServerBuildFresh, type ServerProcess, startServerProcess } from './support/server-process';
import { TcpProxy } from './support/tcp-proxy';
import { testConfig } from './support/test-app';
import { resolveTestTargets } from './support/test-targets';

const REPEAT = Math.max(1, Math.floor(Number(process.env.DW_REPEAT ?? '1')) || 1);
const RUN_SPEED_PX_PER_S = 220;
const TICK_STEP_PX = 11; // 220 px/s × 50 ms
const FROM_DAWN: PlayableCharacterOptions = { mapId: 'windy_meadow', x: 208, y: 640 };
const NEAR_DAWN = (x: number): PlayableCharacterOptions => ({ mapId: 'dawn_village', x, y: 512 });

interface Who {
  player: TestPlayer;
  characterId: string;
}

let prisma: PrismaClient;
const servers: ServerProcess[] = [];
const clients: GameClient[] = [];

const config = testConfig();
const seed = (opts: PlayableCharacterOptions): Promise<Who> => playerWithCharacter(prisma, config, opts);
const row = (characterId: string) =>
  prisma.character.findUniqueOrThrow({ where: { id: characterId }, select: { posX: true, posY: true } });
const lastSelf = (c: GameClient): [number, number] => {
  const s = c.log.filter((e) => e.event === 'world:snapshot').at(-1)?.payload as WorldSnapshot | undefined;
  if (s === undefined) throw new Error('chưa có world:snapshot');
  return [s[2][0], s[2][1]];
};
const indexOf = (c: GameClient, event: string, pred: (p: unknown) => boolean): number =>
  c.log.findIndex((e) => e.event === event && pred(e.payload));

async function start(env: Readonly<Record<string, string>> = {}): Promise<ServerProcess> {
  const s = await startServerProcess(env);
  servers.push(s);
  return s;
}
async function enter(s: ServerProcess, who: Who) {
  const c = connectGame(s.baseUrl, handshakeAuth(who.player, who.characterId), { reconnection: false });
  clients.push(c);
  return { c, ...(await c.enterWorld()) };
}
function closeClients(): void {
  for (const c of clients.splice(0)) c.close();
}

beforeAll(async () => {
  assertServerBuildFresh();
  await resetTestData();
  const { databaseUrl } = resolveTestTargets();
  prisma = withPrismaEnvGuard(() => new PrismaClient({ datasourceUrl: databaseUrl }));
});
afterEach(async () => {
  closeClients();
  await Promise.all(servers.splice(0).map((s) => s.dispose()));
});
afterAll(async () => {
  await prisma?.$disconnect();
});

describe('NT1-31 tiến trình thật', () => {
  it(
    `1. sập giữa lúc chạy: DB lệch ≤ một chu kỳ autosave, khởi động lại vào đúng dòng DB (×${REPEAT})`,
    async () => {
      for (let round = 0; round < REPEAT; round += 1) {
        const a = await seed(FROM_DAWN);
        const first = await start();
        const joined = await enter(first, a);
        expect(joined.enter.spawn).toMatchObject({ x: FROM_DAWN.x });
        await joined.c.sendInputs(Buttons.RIGHT, 220, 50); // giữ RIGHT 11 s ≥ một chu kỳ AUTOSAVE_INTERVAL_MS
        await sleep(150);
        const [lastX] = lastSelf(joined.c);
        first.crash();
        const exit = await first.exited;
        expect(exit.code !== 0 || exit.signal !== null).toBe(true);
        const saved = await row(a.characterId);
        expect(saved.posX).toBeGreaterThan(FROM_DAWN.x ?? 0);
        expect(lastX - saved.posX).toBeGreaterThanOrEqual(-3 * TICK_STEP_PX);
        expect(lastX - saved.posX).toBeLessThanOrEqual(10 * RUN_SPEED_PX_PER_S + TICK_STEP_PX);
        closeClients();
        const second = await start();
        const again = await enter(second, a);
        expect(again.welcome.resumed).toBe(false);
        expect(again.enter.spawn.x).toBe(saved.posX);
        await sleep(300);
        expect(again.c.log.some((e) => e.event === 'kicked')).toBe(false);
        closeClients();
        await second.dispose();
      }
    },
    120_000 * REPEAT,
  );

  it(
    `2. tắt êm (SIGINT): báo → chat system → kicked, thoát mã 0 < 15 s, DB khớp, khởi động lại thấy nhau (×${REPEAT})`,
    async () => {
      for (let round = 0; round < REPEAT; round += 1) {
        const a = await seed(NEAR_DAWN(600));
        const b = await seed(NEAR_DAWN(900));
        const s = await start();
        const ja = await enter(s, a);
        const jb = await enter(s, b);
        void ja.c.sendInputs(Buttons.RIGHT, 60, 50);
        await sleep(1_200);
        const signalledAt = Date.now();
        s.signal('SIGINT');
        const exit = await s.exited;
        expect(exit.code).toBe(0);
        expect(exit.at - signalledAt).toBeLessThan(15_000);
        for (const j of [ja, jb]) {
          const notice = indexOf(j.c, 'system:notice', (p) => (p as SystemNoticePayload).text === SHUTDOWN_NOTICE.text);
          const echo = indexOf(
            j.c,
            'chat:message',
            (p) => (p as { channel: string; text: string }).text === SHUTDOWN_NOTICE.text,
          );
          const kicked = indexOf(j.c, 'kicked', (p) => (p as KickedPayload).reason === 'SERVER_SHUTDOWN');
          expect(notice).toBeGreaterThanOrEqual(0);
          expect(j.c.log[notice]?.payload).toEqual(SHUTDOWN_NOTICE);
          expect(j.c.log[echo]?.payload).toMatchObject({ channel: 'system', text: SHUTDOWN_NOTICE.text });
          expect(notice).toBeLessThan(echo);
          expect(echo).toBeLessThan(kicked);
        }
        const msgs = s.logs.map((l) => l.msg);
        for (const m of ['shutdown.begin', 'shutdown.flushed', 'shutdown.complete']) expect(msgs).toContain(m);
        expect(msgs).not.toContain('shutdown.timeout');
        expect(s.logs.find((l) => l.msg === 'shutdown.flushed')).toMatchObject({ unsaved: 0 });
        expect(s.logs.find((l) => l.msg === 'shutdown.complete')).toMatchObject({ unsaved: 0, exitCode: 0 });
        expect(msgs).not.toContain('persistence.unsaved_on_shutdown');
        const [ax] = lastSelf(ja.c);
        const [bx, by] = lastSelf(jb.c);
        const rowA = await row(a.characterId);
        const rowB = await row(b.characterId);
        expect(Math.abs(rowA.posX - ax)).toBeLessThanOrEqual(TICK_STEP_PX);
        expect([rowB.posX, rowB.posY]).toEqual([bx, by]);
        closeClients();
        const s2 = await start();
        const ra = await enter(s2, a);
        const rb = await enter(s2, b);
        expect([ra.welcome.resumed, rb.welcome.resumed]).toEqual([false, false]);
        expect(ra.enter.spawn).toMatchObject({ x: rowA.posX, y: rowA.posY });
        expect(rb.enter.spawn).toMatchObject({ x: rowB.posX, y: rowB.posY });
        const sees = (eid: number) => (p: unknown) => (p as EntitySpawnPayload).entities.some((e) => e.eid === eid);
        await rb.c.waitFor('entity:spawn', sees(ra.welcome.you.eid));
        await ra.c.waitFor('entity:spawn', sees(rb.welcome.you.eid));
        closeClients();
        await s2.dispose();
      }
    },
    120_000 * REPEAT,
  );

  it(
    `3. D-52: tắt êm khi PostgreSQL chết → vẫn kicked, log error nhân vật chưa lưu, thoát mã 1 < 15 s (×${REPEAT})`,
    async () => {
      const pg = new URL(resolveTestTargets().databaseUrl);
      for (let round = 0; round < REPEAT; round += 1) {
        const a = await seed(NEAR_DAWN(600));
        const proxy = new TcpProxy(pg.hostname, Number(pg.port || '5432'));
        try {
          const viaProxy = new URL(pg.toString());
          viaProxy.hostname = '127.0.0.1';
          viaProxy.port = String(await proxy.start());
          const s = await start({ DATABASE_URL_TEST: viaProxy.toString() });
          const ja = await enter(s, a);
          await ja.c.sendInputs(Buttons.RIGHT, 20, 50); // 1 s < một chu kỳ autosave: chưa có bản nào được lưu
          await sleep(150);
          const before = await row(a.characterId);
          await proxy.stop(); // PostgreSQL "chết" với server con
          const signalledAt = Date.now();
          s.signal('SIGINT');
          const exit = await s.exited;
          expect(exit.code).toBe(1);
          expect(exit.at - signalledAt).toBeLessThan(15_000);
          expect(
            indexOf(ja.c, 'kicked', (p) => (p as KickedPayload).reason === 'SERVER_SHUTDOWN'),
          ).toBeGreaterThanOrEqual(0);
          const msgs = s.logs.map((l) => l.msg);
          expect(msgs).toContain('shutdown.complete');
          expect(msgs).not.toContain('shutdown.timeout');
          const lost = s.logs.filter((l) => l.msg === 'persistence.unsaved_on_shutdown');
          expect(lost).toHaveLength(1);
          expect(lost[0]).toMatchObject({ level: 50, characterId: a.characterId, mapId: 'dawn_village' });
          expect(typeof lost[0]?.x).toBe('number');
          expect(typeof lost[0]?.y).toBe('number');
          expect(s.logs.find((l) => l.msg === 'shutdown.flushed')).toMatchObject({ unsaved: 1 });
          expect(s.logs.find((l) => l.msg === 'shutdown.complete')).toMatchObject({ unsaved: 1, exitCode: 1 });
          expect(await row(a.characterId)).toEqual(before);
          closeClients();
        } finally {
          await proxy.stop();
        }
      }
    },
    120_000 * REPEAT,
  );
});

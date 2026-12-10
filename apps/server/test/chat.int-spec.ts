// P1-31 chat bản đồ trên socket thật (D-11; PROTOCOL.md mục 2.7, 5.5, 5.14, 9, 11.4; A-103, A-291..A-294, A-302;
// NT1-25, NT1-32 phần server; TC-P1-CHAT-01..06, 09): mọi người cùng khu nhận (không giới hạn AOI), khu/map khác không
// nhận, chuẩn hoá + giới hạn độ dài, chống giả mạo `from`, cửa sổ 5 tin / 10 s còn qua nối lại, không lịch sử, kênh
// system, chat tính là hoạt động, log không chứa nội dung. Dòng hệ thống của thông báo MAINTENANCE được seed (A-294)
// nên mọi phép đếm lọc kênh `map`.
import { Buttons, type ChatMessagePayload, type MapEnterPayload, type SystemNoticePayload } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { connectGame, emitWithAck, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { type PlayableCharacterOptions, playerWithCharacter } from './support/game-fixtures';
import type { TestPlayer } from './support/player-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

type ListeningApp = TestApp & { baseUrl: string };
interface Joined {
  c: GameClient;
  player: TestPlayer;
  characterId: string;
  eid: number;
  label: string;
  enter: MapEnterPayload;
}

const DAWN = (x: number): PlayableCharacterOptions => ({ mapId: 'dawn_village', x, y: 512 });
const MEADOW: PlayableCharacterOptions = { mapId: 'windy_meadow', x: 336, y: 640 };
const NEAR_PORTAL = DAWN(3700);
const clients: GameClient[] = [];

const mapLines = (c: GameClient): ChatMessagePayload[] =>
  c.log
    .filter((e) => e.event === 'chat:message' && (e.payload as ChatMessagePayload).channel === 'map')
    .map((e) => e.payload as ChatMessagePayload);
const waitLines = (c: GameClient, n: number, ms = 3_000): Promise<void> =>
  waitFor(() => Promise.resolve(mapLines(c).length >= n), ms, 20);
const warnLines = (spy: ReturnType<typeof vi.spyOn>): Array<Record<string, unknown>> =>
  spy.mock.calls.map((c) => c[0]).filter((m): m is Record<string, unknown> => typeof m === 'object' && m !== null);

function open(app: ListeningApp, player: TestPlayer, characterId: string): GameClient {
  const c = connectGame(app.baseUrl, handshakeAuth(player, characterId), { reconnection: false });
  clients.push(c);
  return c;
}

async function join(app: ListeningApp, opts: PlayableCharacterOptions = DAWN(400)): Promise<Joined> {
  const prisma = app.app.get(PrismaService);
  const { player, characterId } = await playerWithCharacter(prisma, app.config, opts);
  const c = open(app, player, characterId);
  const { welcome, enter } = await c.enterWorld();
  const { name } = await prisma.character.findUniqueOrThrow({ where: { id: characterId }, select: { name: true } });
  return { c, player, characterId, eid: welcome.you.eid, label: name, enter };
}

/** Đóng transport rồi nối lại cùng token + nhân vật; trả client mới đã `map:ready` (resume). */
async function reconnect(app: ListeningApp, j: Joined): Promise<GameClient> {
  j.c.closeTransport();
  await sleep(200);
  const c = open(app, j.player, j.characterId);
  const { welcome } = await c.enterWorld();
  expect(welcome.resumed).toBe(true);
  return c;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeAll(async () => {
  await resetTestData();
});
beforeEach(() => {
  warn = vi.spyOn(Logger.prototype, 'warn');
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const c of clients.splice(0)) c.close();
});

function withApp(env: Record<string, string>): () => ListeningApp {
  let app: ListeningApp | undefined;
  beforeAll(async () => {
    app = await listenTestApp({ ...RELAXED_SOCKET_ENV, ...env });
  });
  afterAll(async () => {
    await app?.close();
  });
  return () => {
    if (app === undefined) throw new Error('app chưa dựng');
    return app;
  };
}

describe('giới hạn mặc định (5 tin / 10 s)', () => {
  const t = withApp({});

  it('1. cùng khu, không giới hạn AOI; map khác không nhận', async () => {
    const a = await join(t(), DAWN(300));
    const b = await join(t(), DAWN(3000));
    const c = await join(t(), MEADOW);
    expect(await a.c.sendChat('Chào cả làng!')).toEqual({ ok: true });
    await waitLines(b.c, 1);
    await sleep(500);
    for (const x of [a, b]) {
      expect(mapLines(x.c)).toHaveLength(1);
      const line = mapLines(x.c)[0];
      expect(Object.keys(line ?? {}).sort()).toEqual(['channel', 'from', 'text', 'ts']);
      expect(line).toEqual({
        channel: 'map',
        from: { eid: a.eid, name: a.label },
        text: 'Chào cả làng!',
        ts: line?.ts,
      });
      expect(Object.keys(line?.from ?? {}).sort()).toEqual(['eid', 'name']);
    }
    expect(mapLines(c.c)).toEqual([]);
  });

  it('5. 6 tin liền → 5 ok + RATE_LIMITED (một vi phạm); 20 tin/2 s → đúng 5 ok, không kick; cửa sổ còn qua nối lại', async () => {
    const a = await join(t());
    const acks = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => a.c.sendChat(`tin ${i}`)));
    expect(acks.slice(0, 5)).toEqual(Array.from({ length: 5 }, () => ({ ok: true })));
    const limited = acks[5] as { ok: boolean; code: string; retryAfterMs: number };
    expect(limited).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
    expect(limited.retryAfterMs).toBeGreaterThan(0);
    expect(limited.retryAfterMs).toBeLessThanOrEqual(10_000);
    const violations = (id: string) =>
      warnLines(warn).filter((l) => l.msg === 'protocol_violation' && l.characterId === id && l.event === 'chat:send');
    expect(violations(a.characterId).map((l) => l.code)).toEqual(['RATE_LIMITED']);
    await sleep(limited.retryAfterMs + 100);
    expect(await a.c.sendChat('lại được')).toEqual({ ok: true });

    const b = await join(t());
    const pending: Array<Promise<unknown>> = [];
    for (let i = 0; i < 20; i += 1) {
      pending.push(b.c.sendChat(`b${i}`));
      if (i < 19) await sleep(95); // 20 tin trong ≈ 1,8 s
    }
    const results = await Promise.all(pending);
    expect(results.filter((r) => (r as { ok: boolean }).ok)).toHaveLength(5);
    expect(b.c.log.some((e) => e.event === 'kicked')).toBe(false);
    expect(violations(b.characterId).length).toBeLessThanOrEqual(3);

    const c = await join(t());
    for (let i = 0; i < 5; i += 1) expect(await c.c.sendChat(`c${i}`)).toEqual({ ok: true });
    const again = await reconnect(t(), c);
    expect(await again.sendChat('sau khi nối lại')).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
  }, 40_000);

  it('6. không có lịch sử: người vào sau không nhận tin cũ', async () => {
    const a = await join(t());
    expect(await a.c.sendChat('tin trước')).toEqual({ ok: true });
    const e = await join(t());
    await sleep(1_000);
    expect(mapLines(e.c)).toEqual([]);
  });

  it('7. kênh system: maintenance → notice rồi chat:message system (không from) trước snapshot; event chỉ notice; resume không gửi', async () => {
    const a = await join(t());
    await a.c.next('world:snapshot');
    const log = a.c.log;
    const firstSnapshot = log.findIndex((e) => e.event === 'world:snapshot');
    const notices = log.flatMap((e, i) => (e.event === 'system:notice' ? [i] : []));
    expect(notices.length).toBeGreaterThanOrEqual(2);
    for (const i of notices) {
      const notice = log[i]?.payload as SystemNoticePayload;
      expect(i).toBeLessThan(firstSnapshot);
      const after = log[i + 1];
      if (notice.kind === 'maintenance') {
        expect(after?.event).toBe('chat:message');
        expect(after?.payload).toEqual({ channel: 'system', text: notice.text, ts: expect.any(Number) as number });
      } else {
        expect(notice.kind).toBe('event');
        expect(after?.event === 'chat:message').toBe(false);
      }
    }
    expect(notices.filter((i) => (log[i]?.payload as SystemNoticePayload).kind === 'maintenance')).toHaveLength(1);
    expect(log.filter((e) => e.event === 'chat:message')).toHaveLength(1);
    const again = await reconnect(t(), a);
    await again.next('world:snapshot');
    await sleep(300);
    expect(again.log.filter((e) => e.event === 'system:notice' || e.event === 'chat:message')).toEqual([]);
  });

  it('9. log chat.send chỉ có event, characterId, len; không log nào chứa nội dung', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const a = await join(t());
    const text = 'nội dung bí mật 4242';
    expect(await a.c.sendChat(text)).toEqual({ ok: true });
    const lines = warnLines(log).filter((l) => l.msg === 'chat.send' && l.characterId === a.characterId);
    expect(lines).toEqual([
      { msg: 'chat.send', event: 'chat:send', characterId: a.characterId, len: [...text].length },
    ]);
    const all = JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
    expect(all).not.toContain('bí mật');
  });

  it('10. đổi map (NT1-25): khu cũ không còn nhận; khu mới chỉ nhận sau map:ready, không gửi bù', async () => {
    const b = await join(t(), DAWN(3000));
    const c = await join(t(), MEADOW);
    const a = await join(t(), NEAR_PORTAL);
    await a.c.sendInputs(Buttons.RIGHT, 30, 50);
    const enter = (await a.c.waitFor(
      'map:enter',
      (p) => (p as MapEnterPayload).reason === 'portal',
      6_000,
    )) as MapEnterPayload;
    expect(enter.mapId).toBe('windy_meadow');
    expect(await b.c.sendChat('từ làng')).toEqual({ ok: true });
    expect(await c.c.sendChat('từ đồng cỏ, trước map:ready')).toEqual({ ok: true });
    await waitLines(c.c, 1);
    await sleep(300);
    expect(mapLines(a.c)).toEqual([]);
    expect(await emitWithAck(a.c.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId })).toEqual({
      ok: true,
    });
    await a.c.next('world:snapshot');
    expect(await c.c.sendChat('từ đồng cỏ, sau map:ready')).toEqual({ ok: true });
    await waitLines(a.c, 1);
    expect(mapLines(a.c).map((l) => l.text)).toEqual(['từ đồng cỏ, sau map:ready']);
  });
});

describe('CHAT_RATE_COUNT=1000 (kiểm nội dung)', () => {
  const t = withApp({ CHAT_RATE_COUNT: '1000' });

  it('3. rỗng / quá dài / quá thô / ký tự điều khiển / HTML; CHAT_* không là vi phạm, không có system:notice', async () => {
    const a = await join(t());
    const noticesBefore = a.c.log.filter((e) => e.event === 'system:notice').length;
    for (const raw of ['', '   \n\t  ', '​​'])
      expect(await a.c.sendChat(raw)).toEqual({ ok: false, code: 'CHAT_EMPTY' });
    const send = async (raw: string): Promise<string | undefined> => {
      const n = mapLines(a.c).length;
      expect(await a.c.sendChat(raw)).toEqual({ ok: true });
      await waitLines(a.c, n + 1);
      return mapLines(a.c)[n]?.text;
    };
    expect([...((await send('ệ'.repeat(200))) ?? '')]).toHaveLength(200);
    expect(await a.c.sendChat('ệ'.repeat(201))).toEqual({ ok: false, code: 'CHAT_TOO_LONG' });
    expect([...((await send('\u{1F600}'.repeat(200))) ?? '')]).toHaveLength(200);
    expect(await a.c.sendChat('a'.repeat(401))).toEqual({ ok: false, code: 'INVALID_PAYLOAD' });
    expect(await send('a\u0000b‮c')).toBe('abc');
    const html = '<img src=x onerror=alert(1)>';
    expect(await send(html)).toBe(html);
    const chatViolations = warnLines(warn).filter(
      (l) => l.msg === 'protocol_violation' && typeof l.code === 'string' && l.code.startsWith('CHAT_'),
    );
    expect(chatViolations).toEqual([]);
    expect(a.c.log.filter((e) => e.event === 'system:notice')).toHaveLength(noticesBefore);
  });

  it('4. giả mạo: from / characterId thừa, channel world → INVALID_PAYLOAD; from luôn là entity của người gửi', async () => {
    const a = await join(t());
    const b = await join(t());
    const bad = [
      { channel: 'map', text: 'x', from: { eid: b.eid, name: b.label } },
      { channel: 'map', text: 'x', characterId: b.characterId },
      { channel: 'world', text: 'x' },
    ];
    for (const p of bad)
      expect(await emitWithAck(a.c.socket, 'chat:send', p)).toMatchObject({ code: 'INVALID_PAYLOAD' });
    expect(await a.c.sendChat('thật')).toEqual({ ok: true });
    await waitLines(b.c, 1);
    expect(mapLines(b.c).map((l) => l.from)).toEqual([{ eid: a.eid, name: a.label }]);
  });
});

describe('MAP_INSTANCE_CAPACITY=2', () => {
  const t = withApp({ MAP_INSTANCE_CAPACITY: '2' });

  it('2. khu khác của cùng map không nhận', async () => {
    const a = await join(t());
    const b = await join(t());
    const d = await join(t());
    expect([a.enter.instanceId, b.enter.instanceId, d.enter.instanceId]).toEqual([
      'dawn_village:1',
      'dawn_village:1',
      'dawn_village:2',
    ]);
    expect(await a.c.sendChat('chỉ khu 1')).toEqual({ ok: true });
    await waitLines(b.c, 1);
    await sleep(500);
    expect(mapLines(d.c)).toEqual([]);
  });
});

describe('IDLE_TIMEOUT_MS=1500', () => {
  const t = withApp({ IDLE_TIMEOUT_MS: '1500' });

  it('8. chat mỗi giây giữ socket 4 s; ngừng → kicked IDLE_TIMEOUT ≤ 3 s', async () => {
    const a = await join(t());
    for (let i = 0; i < 5; i += 1) {
      expect(await a.c.sendChat(`còn đây ${i}`)).toEqual({ ok: true });
      if (i < 4) await sleep(1_000);
    }
    const lastAt = Date.now();
    expect(a.c.log.some((e) => e.event === 'kicked')).toBe(false);
    expect(await a.c.next('kicked', 4_000)).toMatchObject({ reason: 'IDLE_TIMEOUT' });
    expect(Date.now() - lastAt).toBeLessThanOrEqual(3_000);
  }, 20_000);
});

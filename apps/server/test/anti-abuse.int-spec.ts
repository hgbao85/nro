// P1-26 chống lạm dụng trên socket thật (PROTOCOL.md mục 3.2–3.6, 5.3–5.6, 9; D-08, D-29, A-200, A-201, A-202, SD-2;
// TC-P1-AC-01..04): cổng trạng thái, allowlist, zod, seq, rate limit theo event, ack đúng một lần, `error` ≤ 1/s/mã,
// 10 vi phạm → kick + audit, message quá 1 KB đóng transport rồi lưu + gỡ entity.
import { Buttons, type WorldSnapshot } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/infra/prisma/prisma.service';
import { AuditService } from '../src/modules/audit';
import { WorldService } from '../src/modules/world';
import { connectGame, emitWithAck, type GameClient, handshakeAuth, sleep } from './support/game-client';
import { playerWithCharacter } from './support/game-fixtures';
import { resetTestData } from './support/reset-test-data';
import { RELAXED_SOCKET_ENV } from './support/socket-env';
import { listenTestApp, type TestApp } from './support/test-app';
import { waitFor } from './support/wait-for';

let t: TestApp & { baseUrl: string };
let prisma: PrismaService;
const clients: GameClient[] = [];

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

interface Joined {
  c: GameClient;
  accountId: string;
  characterId: string;
  enter: { mapId: string; instanceId: string; spawn: { x: number } };
}

/** Kết nối tới khi có `map:enter`; `ready` = gửi luôn map:ready (ack ok) và chờ player:stats. */
async function join(ready: boolean, reconnection = true): Promise<Joined> {
  const { player, characterId } = await playerWithCharacter(prisma, t.config);
  const c = connectGame(t.baseUrl, handshakeAuth(player, characterId), { reconnection });
  clients.push(c);
  if (ready) {
    const { enter } = await c.enterWorld();
    return { c, accountId: player.accountId, characterId, enter };
  }
  await c.next('session:welcome');
  const enter = (await c.next('map:enter')) as Joined['enter'];
  return { c, accountId: player.accountId, characterId, enter };
}

const errorsOf = (c: GameClient): unknown[] => c.log.filter((e) => e.event === 'error').map((e) => e.payload);
const lastSnapshot = (c: GameClient): WorldSnapshot | undefined =>
  c.log.filter((e) => e.event === 'world:snapshot').at(-1)?.payload as WorldSnapshot | undefined;

describe('cổng trạng thái (D-29)', () => {
  it('move:input trước map:ready bị bỏ lặng lẽ; sau map:ready seq 1 được nhận (ackSeq 1)', async () => {
    const { c, enter } = await join(false);
    c.socket.emit('move:input', [1, Buttons.RIGHT]);
    c.socket.emit('move:input', [2, Buttons.RIGHT]);
    await sleep(300);
    expect(errorsOf(c)).toEqual([]);
    expect(await emitWithAck(c.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId })).toEqual({
      ok: true,
    });
    c.socket.emit('move:input', [1, 0]);
    await waitFor(() => Promise.resolve(lastSnapshot(c)?.[1] === 1), 3_000);
    expect(errorsOf(c)).toEqual([]);
  });

  it('chat:send trước map:ready → ack NOT_IN_GAME; sau map:ready → ack INTERNAL, không tính vi phạm (SD-2)', async () => {
    const { c, enter } = await join(false);
    expect(await emitWithAck(c.socket, 'chat:send', { channel: 'map', text: 'chào' })).toEqual({
      ok: false,
      code: 'NOT_IN_GAME',
    });
    await emitWithAck(c.socket, 'map:ready', { mapId: enter.mapId, instanceId: enter.instanceId });
    expect(await emitWithAck(c.socket, 'chat:send', { channel: 'map', text: 'chào' })).toEqual({
      ok: false,
      code: 'INTERNAL',
    });
  });
});

describe('allowlist, zod, seq', () => {
  it('event lạ → error UNKNOWN_EVENT; event lạ có ack → ack UNKNOWN_EVENT', async () => {
    const { c } = await join(true);
    c.socket.emit('teleport', { x: 1, y: 2 });
    expect(await c.next('error')).toEqual({
      code: 'UNKNOWN_EVENT',
      message: expect.any(String) as string,
      event: 'teleport',
    });
    expect(await emitWithAck(c.socket, 'teleport', {})).toEqual({ ok: false, code: 'UNKNOWN_EVENT' });
  });

  it('[seq, buttons, x] → error INVALID_PAYLOAD, vị trí không đổi', async () => {
    const { c, enter } = await join(true);
    c.socket.emit('move:input', [1, 2, 3]);
    expect(await c.next('error')).toMatchObject({ code: 'INVALID_PAYLOAD', event: 'move:input' });
    await sleep(200);
    expect(lastSnapshot(c)?.[1]).toBe(0);
    expect(Math.abs((lastSnapshot(c)?.[2][0] ?? 0) - enter.spawn.x)).toBeLessThan(1);
  });

  it('seq cũ hoặc trùng → error SEQ_INVALID', async () => {
    const { c } = await join(true);
    c.socket.emit('move:input', [5, 0]);
    c.socket.emit('move:input', [5, 0]);
    expect(await c.next('error')).toMatchObject({ code: 'SEQ_INVALID', event: 'move:input' });
  });
});

describe('rate limit theo event (PROTOCOL.md mục 9)', () => {
  it('5 time:ping cùng lúc → 3 time:pong, error RATE_LIMITED từ gói thứ 4 (một error mỗi giây)', async () => {
    const { c } = await join(true);
    for (let i = 0; i < 5; i += 1) c.socket.emit('time:ping', { clientTime: i });
    await c.next('error');
    await sleep(300);
    expect(
      c.log.filter((e) => e.event === 'time:pong').map((e) => (e.payload as { clientTime: number }).clientTime),
    ).toEqual([0, 1, 2]);
    expect(errorsOf(c)).toEqual([{ code: 'RATE_LIMITED', message: expect.any(String) as string, event: 'time:ping' }]);
  });

  it('3 map:ready cùng lúc → ack thứ ba RATE_LIMITED kèm retryAfterMs', async () => {
    const { c, enter } = await join(false);
    const payload = { mapId: enter.mapId, instanceId: enter.instanceId };
    const acks = await Promise.all([1, 2, 3].map(() => emitWithAck(c.socket, 'map:ready', payload)));
    expect(acks.slice(0, 2)).toEqual([{ ok: true }, { ok: true }]);
    expect(acks[2]).toMatchObject({ ok: false, code: 'RATE_LIMITED' });
    expect((acks[2] as { retryAfterMs: number }).retryAfterMs).toBeGreaterThan(0);
  });
});

describe('vi phạm và kick (D-08)', () => {
  it('error tối đa 1 lần mỗi mã mỗi giây', async () => {
    const { c } = await join(true);
    for (let i = 0; i < 5; i += 1) c.socket.emit(`bad${i}`);
    await c.next('error');
    await sleep(400);
    expect(errorsOf(c)).toHaveLength(1);
    await sleep(700);
    c.socket.emit('bad-again');
    await c.next('error');
    expect(errorsOf(c)).toHaveLength(2);
  });

  it('10 vi phạm được tính → kicked PROTOCOL_VIOLATION, entity gỡ, audit session.kick có { reason, counts }', async () => {
    const { c, accountId, characterId } = await join(true);
    for (let i = 0; i < 10; i += 1) c.socket.emit(`flood${i}`);
    expect(await c.next('kicked')).toMatchObject({ reason: 'PROTOCOL_VIOLATION' });
    await waitFor(() => Promise.resolve(t.app.get(WorldService).findByAccount(accountId).length === 0), 2_000);
    await t.app.get(AuditService).flush();
    const audit = await prisma.auditLog.findFirst({ where: { action: 'session.kick', targetId: accountId } });
    expect(audit).toMatchObject({ actorAccountId: accountId, characterId, targetType: 'account' });
    expect(audit?.metadata).toEqual({ reason: 'PROTOCOL_VIOLATION', counts: { UNKNOWN_EVENT: 10 } });
  });
});

describe('message quá 1 KB (TC-P1-AC-04)', () => {
  it('message 2 KB qua websocket → transport đóng, log PAYLOAD_TOO_LARGE, entity được lưu và gỡ', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn');
    const { c, accountId, characterId, enter } = await join(true, false);
    await c.sendInputs(Buttons.RIGHT, 10, 50);
    await waitFor(() => Promise.resolve((lastSnapshot(c)?.[2][0] ?? 0) > enter.spawn.x + 30), 5_000);
    c.socket.emit('chat:send', { channel: 'map', text: 'x'.repeat(2_048) });
    await waitFor(() => Promise.resolve(!c.socket.connected), 3_000);
    await waitFor(() => Promise.resolve(t.app.get(WorldService).findByAccount(accountId).length === 0), 3_000);
    await waitFor(async () => {
      const row = await prisma.character.findUniqueOrThrow({ where: { id: characterId }, select: { posX: true } });
      return row.posX > enter.spawn.x;
    }, 2_000);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'protocol_violation', code: 'PAYLOAD_TOO_LARGE' }),
    );
  });
});

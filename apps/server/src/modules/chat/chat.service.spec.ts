// D-11; PROTOCOL.md mục 5.5, 5.14, 11.4; A-103, A-293, A-294: chuẩn hoá và kiểm độ dài, payload phát đúng trường công
// khai (D-32), không escape HTML, mốc hoạt động chỉ khi thành công, log không chứa nội dung, kênh system.
import { CHAT_MAX_LEN, type ChatMessagePayload, type SystemNoticePayload } from '@dw/shared';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../../infra/config/app-config';
import { type GameNamespace, type PlayerEntity, type PlayerLink, WorldTransport } from '../world';
import type { ChatBus } from './chat-bus';
import { ChatService } from './chat.service';

Logger.overrideLogger(false);

const config = { CHAT_MAX_LEN } as AppConfig;

function setup() {
  const sent: Array<[string, string, ChatMessagePayload]> = [];
  const order: string[] = [];
  const bus: ChatBus = {
    toRoom: (room, m) => {
      sent.push(['room', room, m]);
      order.push('chat:message');
    },
    toAll: (m) => {
      sent.push(['all', '', m]);
      order.push('chat:message');
    },
  };
  const nspEmit = vi.fn((event: string) => order.push(event));
  const transport = new WorldTransport();
  transport.attach({ emit: nspEmit } as unknown as GameNamespace);
  let now = 5_000;
  const chat = new ChatService(bus, transport, { now: () => now }, config);
  const entity = {
    eid: 12,
    characterId: 'chr-1',
    accountId: 'acc-1',
    lifecycle: 'ACTIVE',
    readyReceived: true,
    link: {} as PlayerLink,
    profile: { name: 'Tc7_42', race: 'HUMAN' },
    instance: { room: 'map:dawn_village:1', mapId: 'dawn_village', instanceId: 'dawn_village:1' },
    lastActiveAt: 0,
  } as unknown as PlayerEntity;
  return { chat, sent, order, nspEmit, entity, setNow: (ms: number) => (now = ms) };
}

const textOf = (t: ReturnType<typeof setup>): string | undefined => t.sent.at(-1)?.[2].text;

describe('ChatService.sendMap', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(['', '  \n\t ', '​​', '‮'])('%j → CHAT_EMPTY, không phát', (raw) => {
    const t = setup();
    expect(t.chat.sendMap(t.entity, raw)).toEqual({ ok: false, code: 'CHAT_EMPTY' });
    expect(t.sent).toEqual([]);
  });

  it('đúng CHAT_MAX_LEN code point → ok (emoji = 1); CHAT_MAX_LEN + 1 → CHAT_TOO_LONG', () => {
    const t = setup();
    expect(t.chat.sendMap(t.entity, 'ệ'.repeat(CHAT_MAX_LEN))).toEqual({ ok: true });
    expect([...(textOf(t) ?? '')]).toHaveLength(CHAT_MAX_LEN);
    expect(t.chat.sendMap(t.entity, '😀'.repeat(CHAT_MAX_LEN))).toEqual({ ok: true });
    expect([...(textOf(t) ?? '')]).toHaveLength(CHAT_MAX_LEN);
    expect(t.chat.sendMap(t.entity, 'ệ'.repeat(CHAT_MAX_LEN + 1))).toEqual({ ok: false, code: 'CHAT_TOO_LONG' });
    expect(t.sent).toHaveLength(2);
  });

  it('ký tự điều khiển, zero-width, đảo chiều bị bỏ; HTML giữ nguyên (client hiển thị text thuần)', () => {
    const t = setup();
    t.chat.sendMap(t.entity, 'a\u0000b‮c‍');
    expect(textOf(t)).toBe('abc');
    const html = '<img src=x onerror=alert(1)>';
    t.chat.sendMap(t.entity, html);
    expect(textOf(t)).toBe(html);
  });

  it('phát tới room của khu với đúng các trường channel, from { eid, name }, text, ts', () => {
    const t = setup();
    const before = Date.now();
    expect(t.chat.sendMap(t.entity, '  Chào cả làng!  ')).toEqual({ ok: true });
    const [kind, room, msg] = t.sent[0] ?? [];
    expect(kind).toBe('room');
    expect(room).toBe('map:dawn_village:1');
    expect(Object.keys(msg ?? {}).sort()).toEqual(['channel', 'from', 'text', 'ts']);
    expect(Object.keys(msg?.from ?? {}).sort()).toEqual(['eid', 'name']);
    expect(msg).toMatchObject({ channel: 'map', from: { eid: 12, name: 'Tc7_42' }, text: 'Chào cả làng!' });
    expect(msg?.ts).toBeGreaterThanOrEqual(before);
    expect(msg?.ts).toBeLessThanOrEqual(Date.now());
  });

  it('lastActiveAt chỉ đổi khi phát thành công (A-293)', () => {
    const t = setup();
    t.setNow(7_000);
    t.chat.sendMap(t.entity, '   ');
    expect(t.entity.lastActiveAt).toBe(0);
    t.chat.sendMap(t.entity, 'x'.repeat(CHAT_MAX_LEN + 1));
    expect(t.entity.lastActiveAt).toBe(0);
    t.chat.sendMap(t.entity, 'ok');
    expect(t.entity.lastActiveAt).toBe(7_000);
  });

  it('log chat.send chỉ có msg, event, characterId, len; không bao giờ có nội dung', () => {
    const log = vi.spyOn(Logger.prototype, 'log');
    const t = setup();
    const secret = 'nội dung riêng tư 123';
    t.chat.sendMap(t.entity, secret);
    const lines = log.mock.calls.map((c) => c[0] as Record<string, unknown>);
    const line = lines.find((l) => l.msg === 'chat.send');
    expect(Object.keys(line ?? {}).sort()).toEqual(['characterId', 'event', 'len', 'msg']);
    expect(line).toEqual({ msg: 'chat.send', event: 'chat:send', characterId: 'chr-1', len: [...secret].length });
    expect(JSON.stringify(log.mock.calls)).not.toContain('riêng tư');
  });

  it.each([
    ['chưa ACTIVE', { lifecycle: 'LINKDEAD' }],
    ['không socket', { link: null }],
    ['chưa map:ready', { readyReceived: false }],
  ])('phòng thủ: %s → NOT_IN_GAME, không phát, không đổi lastActiveAt', (_label, patch) => {
    const t = setup();
    Object.assign(t.entity, patch);
    expect(t.chat.sendMap(t.entity, 'chào')).toEqual({ ok: false, code: 'NOT_IN_GAME' });
    expect(t.sent).toEqual([]);
    expect(t.entity.lastActiveAt).toBe(0);
  });
});

describe('ChatService.announceToAll', () => {
  it('maintenance → system:notice rồi chat:message kênh system (không from) tới mọi socket', () => {
    const t = setup();
    const notice: SystemNoticePayload = { kind: 'maintenance', text: 'Máy chủ đang khởi động lại.' };
    t.chat.announceToAll(notice);
    expect(t.order).toEqual(['system:notice', 'chat:message']);
    expect(t.nspEmit).toHaveBeenCalledWith('system:notice', notice);
    const [kind, , msg] = t.sent[0] ?? [];
    expect(kind).toBe('all');
    expect(msg).toEqual({ channel: 'system', text: notice.text, ts: expect.any(Number) as number });
  });

  it.each(['info', 'warning', 'event'] as const)('%s → chỉ system:notice, không chép vào chat', (kind) => {
    const t = setup();
    t.chat.announceToAll({ kind, text: 'x' });
    expect(t.order).toEqual(['system:notice']);
    expect(t.sent).toEqual([]);
  });
});

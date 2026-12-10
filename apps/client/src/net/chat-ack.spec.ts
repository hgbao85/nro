// P1-45 — gửi `chat:send` và đọc ack (PROTOCOL.md mục 5.5, 3.2; D-29; TC-P1-CHAT-10): cổng đóng → OFFLINE không emit;
// ack ok; mọi mã lỗi (kèm retryAfterMs); mã lạ → UNKNOWN; hết hạn → TIMEOUT; ack sai dạng → UNKNOWN; giải quyết đúng
// một lần, không gửi lại; DEV kiểm payload bằng schema của @dw/shared.
import { ACK_TIMEOUT_MS, CHAT_RAW_MAX_LEN, ErrorCode, type ChatSendPayload } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { chatAckResult, isErrorCode, sendChatWithAck } from './chat-ack';
import type { ChatSendResult, GameIoSocket } from './game-socket-types';
import { FakeGameIo } from './testing/fake-game-io';
import { flushMicrotasks } from './testing/manual-timers';

const PAYLOAD: ChatSendPayload = { channel: 'map', text: 'Xin chào khu 1' };

function fakeIo(): FakeGameIo {
  return new FakeGameIo(() => undefined);
}

/** Theo dõi promise: `value` có khi đã giải quyết. */
function track(p: Promise<ChatSendResult>): { value: ChatSendResult | undefined; count: number } {
  const box: { value: ChatSendResult | undefined; count: number } = { value: undefined, count: 0 };
  void p.then((v) => {
    box.value = v;
    box.count += 1;
  });
  return box;
}

describe('sendChatWithAck', () => {
  it('cổng gameplay đóng → OFFLINE ngay, không emit gì', async () => {
    const io = fakeIo();
    await expect(sendChatWithAck(io, () => false, PAYLOAD, true)).resolves.toEqual({ ok: false, code: 'OFFLINE' });
    expect(io.emits).toEqual([]);
    expect(io.chatAcks).toEqual([]);
  });

  it('emit chat:send với payload và hạn ACK_TIMEOUT_MS; ack ok → { ok: true }', async () => {
    const io = fakeIo();
    const result = track(sendChatWithAck(io, () => true, PAYLOAD, false));
    expect(io.emitted('chat:send')).toEqual([{ event: 'chat:send', args: [PAYLOAD] }]);
    expect(io.chatAcks[0]?.timeoutMs).toBe(ACK_TIMEOUT_MS);
    expect(io.acks).toEqual([]); // không lẫn với ack của map:ready
    await flushMicrotasks();
    expect(result.value).toBeUndefined(); // chưa có ack thì chưa giải quyết
    io.ackLast({ ok: true });
    await flushMicrotasks();
    expect(result.value).toEqual({ ok: true });
  });

  it.each(Object.values(ErrorCode))('ack lỗi %s → giữ nguyên mã', async (code) => {
    const io = fakeIo();
    const p = sendChatWithAck(io, () => true, PAYLOAD, false);
    io.ackLast({ ok: false, code, message: 'x' });
    await expect(p).resolves.toEqual({ ok: false, code });
  });

  it('RATE_LIMITED kèm retryAfterMs → chép retryAfterMs (kể cả 0)', async () => {
    const io = fakeIo();
    const p = sendChatWithAck(io, () => true, PAYLOAD, false);
    io.ackLast({ ok: false, code: 'RATE_LIMITED', retryAfterMs: 4_321 });
    await expect(p).resolves.toEqual({ ok: false, code: 'RATE_LIMITED', retryAfterMs: 4_321 });
    expect(chatAckResult(null, { ok: false, code: 'RATE_LIMITED', retryAfterMs: 0 })).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
      retryAfterMs: 0,
    });
  });

  it('mã lạ (server mới hơn) → UNKNOWN', async () => {
    const io = fakeIo();
    const p = sendChatWithAck(io, () => true, PAYLOAD, false);
    io.ackLast({ ok: false, code: 'CHAT_SOMETHING_NEW' });
    await expect(p).resolves.toEqual({ ok: false, code: 'UNKNOWN' });
  });

  it('hết hạn chờ ack → TIMEOUT', async () => {
    const io = fakeIo();
    const p = sendChatWithAck(io, () => true, PAYLOAD, false);
    io.ackLast(new Error('operation has timed out'));
    await expect(p).resolves.toEqual({ ok: false, code: 'TIMEOUT' });
  });

  it.each<[string, unknown]>([
    ['chuỗi', 'rác'],
    ['null', null],
    ['ok không phải boolean', { ok: 'yes' }],
    ['lỗi thiếu code', { ok: false }],
    ['retryAfterMs âm', { ok: false, code: 'RATE_LIMITED', retryAfterMs: -1 }],
    ['retryAfterMs lẻ', { ok: false, code: 'RATE_LIMITED', retryAfterMs: 1.5 }],
  ])('ack sai dạng (%s) → UNKNOWN', async (_name, res) => {
    const io = fakeIo();
    const p = sendChatWithAck(io, () => true, PAYLOAD, false);
    io.ackLast(res);
    await expect(p).resolves.toEqual({ ok: false, code: 'UNKNOWN' });
  });

  it('giải quyết đúng một lần, không bao giờ tự gửi lại', async () => {
    let calls = 0;
    const io: Pick<GameIoSocket, 'emitWithAckTimeout'> = {
      emitWithAckTimeout: (_event, _payload, _timeoutMs, cb) => {
        calls += 1;
        cb(null, { ok: false, code: 'INTERNAL' });
        cb(null, { ok: true });
        cb(new Error('operation has timed out'), undefined);
      },
    };
    const result = track(sendChatWithAck(io, () => true, PAYLOAD, false));
    await flushMicrotasks();
    expect(result).toEqual({ value: { ok: false, code: 'INTERNAL' }, count: 1 });
    expect(calls).toBe(1);
  });

  it('DEV: payload sai schema ném lỗi (bug của client), không emit; production thì gửi nguyên', () => {
    const tooLong: ChatSendPayload = { channel: 'map', text: 'a'.repeat(CHAT_RAW_MAX_LEN + 1) };
    const dev = fakeIo();
    expect(() => sendChatWithAck(dev, () => true, tooLong, true)).toThrow();
    expect(dev.emits).toEqual([]);
    const prod = fakeIo();
    void sendChatWithAck(prod, () => true, tooLong, false);
    expect(prod.emitted('chat:send')).toHaveLength(1);
  });
});

describe('isErrorCode', () => {
  it('chỉ nhận mã của ErrorCode', () => {
    expect(Object.values(ErrorCode).every(isErrorCode)).toBe(true);
    expect(['UNKNOWN', 'OFFLINE', 'TIMEOUT', 'ok', ''].some(isErrorCode)).toBe(false);
  });
});

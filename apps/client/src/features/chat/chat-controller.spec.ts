// Luồng gửi chat (C5.1 bước 1–6, PROTOCOL.md mục 5.5, D-11, D-29, A-307, TC-P1-CHAT-04, -10, -11): chặn trước khi
// gửi (rỗng, quá dài, đang chờ ack, chưa active, cửa sổ trượt cục bộ + biên 300 ms), giữ/xoá chữ, blur hay giữ focus,
// thông báo theo mã ack, không bao giờ tự gửi lại.
import { CHAT_RATE_WINDOW_MS } from '@dw/shared';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { ChatSender, ChatSendResult, ConnectionState } from '../../net/game-socket-types';
import { CHAT_LOCAL_RATE_MARGIN_MS, createChatStore, type ChatStore } from '../../state/chat-store';
import { noticeCodeForFailure, submitChat, type ChatSubmitDeps } from './chat-controller';

type SendMock = Mock<(text: string) => Promise<ChatSendResult>>;

interface Deferred {
  sender: { sendChat: SendMock };
  resolve(r: ChatSendResult): void;
}

/** Sender giả: mỗi lần gửi trả một promise do test tự resolve. */
function deferredSender(): Deferred {
  let resolve: (r: ChatSendResult) => void = () => undefined;
  const sendChat: SendMock = vi.fn(
    (_text: string) =>
      new Promise<ChatSendResult>((r) => {
        resolve = r;
      }),
  );
  return { sender: { sendChat }, resolve: (r) => resolve(r) };
}

function immediateSender(result: ChatSendResult): { sendChat: SendMock } {
  return { sendChat: vi.fn((_text: string) => Promise.resolve(result)) };
}

let chat: ChatStore;
let clock: number;
let connection: ConnectionState;
let blur: Mock<() => void>;

function deps(sender: ChatSender | null, keepFocus = false): ChatSubmitDeps {
  return { chat, sender, connection: () => connection, now: () => clock, keepFocus, blur };
}

const state = () => chat.getState();

beforeEach(() => {
  chat = createChatStore();
  clock = 50_000;
  connection = 'active';
  blur = vi.fn();
});

describe('submitChat: chặn trước khi gửi', () => {
  it('rỗng sau chuẩn hoá → chỉ blur (kết thúc gõ), không thông báo, không gửi — cả ở chế độ cảm ứng', async () => {
    const sender = immediateSender({ ok: true });
    state().setDraft(' \n\t ​ ');
    await submitChat(deps(sender));
    await submitChat(deps(sender, true));
    expect(blur).toHaveBeenCalledTimes(2);
    expect(state().notice).toBeNull();
    expect(sender.sendChat).not.toHaveBeenCalled();
    expect(state().sentAt).toEqual([]);
    expect(state().draft).toBe(' \n\t ​ ');
  });

  it('quá `limits.maxLen` code point → CHAT_TOO_LONG, giữ focus và chữ', async () => {
    const sender = immediateSender({ ok: true });
    state().setDraft('a'.repeat(201));
    await submitChat(deps(sender));
    expect(state().notice).toEqual({ code: 'CHAT_TOO_LONG', until: null });
    expect(blur).not.toHaveBeenCalled();
    expect(sender.sendChat).not.toHaveBeenCalled();
    expect(state().draft).toBe('a'.repeat(201));

    // Giới hạn lấy từ session:welcome.limits
    state().setLimits({ chatMaxLen: 5, chatRateCount: 5, chatRateWindowMs: 10_000, inputMaxPerSec: 30 });
    state().setDraft('abcdef');
    await submitChat(deps(sender));
    expect(state().notice?.code).toBe('CHAT_TOO_LONG');
    state().setDraft('  abcde  ');
    await submitChat(deps(sender));
    expect(sender.sendChat).toHaveBeenCalledWith('abcde');
  });

  it('đang chờ ack → bỏ qua (không gửi trùng)', async () => {
    const d = deferredSender();
    state().setDraft('chào');
    const first = submitChat(deps(d.sender));
    await submitChat(deps(d.sender));
    await submitChat(deps(d.sender));
    expect(d.sender.sendChat).toHaveBeenCalledTimes(1);
    expect(state().sentAt).toHaveLength(1);
    d.resolve({ ok: true });
    await first;
    expect(state().pending).toBe(false);
  });

  it('chưa có socket hoặc chưa active → OFFLINE, giữ chữ, không ghi mốc', async () => {
    state().setDraft('chào');
    await submitChat(deps(null));
    expect(state().notice).toEqual({ code: 'OFFLINE', until: null });
    const sender = immediateSender({ ok: true });
    for (const c of ['idle', 'connecting', 'loading-map', 'reconnecting', 'kicked', 'failed', 'closed'] as const) {
      state().setNotice(null);
      connection = c;
      await submitChat(deps(sender));
      expect(state().notice?.code).toBe('OFFLINE');
    }
    expect(sender.sendChat).not.toHaveBeenCalled();
    expect(state().draft).toBe('chào');
    expect(state().sentAt).toEqual([]);
    expect(state().pending).toBe(false);
  });

  it('cửa sổ trượt cục bộ: tin thứ 6 trong 10 s bị chặn, đếm ngược tới mốc cũ nhất + 10 s + 300 ms', async () => {
    const sender = immediateSender({ ok: true });
    for (let i = 0; i < 5; i += 1) {
      clock = 50_000 + i * 1_000;
      state().setDraft(`tin ${i}`);
      await submitChat(deps(sender));
    }
    expect(sender.sendChat).toHaveBeenCalledTimes(5);
    clock = 55_000;
    state().setDraft('tin 5');
    await submitChat(deps(sender));
    expect(sender.sendChat).toHaveBeenCalledTimes(5);
    expect(state().notice).toEqual({
      code: 'RATE_LIMITED',
      until: 50_000 + CHAT_RATE_WINDOW_MS + CHAT_LOCAL_RATE_MARGIN_MS,
    });
    expect(state().draft).toBe('tin 5');
    expect(state().sentAt).toHaveLength(5);

    // Mốc cũ đúng 10 000 ms đã hết hạn (A-291): gửi được.
    clock = 50_000 + CHAT_RATE_WINDOW_MS;
    await submitChat(deps(sender));
    expect(sender.sendChat).toHaveBeenCalledTimes(6);
    expect(sender.sendChat).toHaveBeenLastCalledWith('tin 5');
  });
});

describe('submitChat: gửi và ack', () => {
  it('gửi chữ đã chuẩn hoá; lúc chờ: pending, có mốc gửi, đã blur (PC); ack ok → xoá chữ và thông báo', async () => {
    const d = deferredSender();
    state().setDraft('  xin   chào\nbạn ');
    state().setNotice({ code: 'SEND_FAILED', until: null });
    const done = submitChat(deps(d.sender));
    expect(d.sender.sendChat).toHaveBeenCalledWith('xin chào bạn');
    expect(state().pending).toBe(true);
    expect(state().sentAt).toEqual([50_000]);
    expect(blur).toHaveBeenCalledTimes(1);
    d.resolve({ ok: true });
    await done;
    expect(state().draft).toBe('');
    expect(state().notice).toBeNull();
    expect(state().pending).toBe(false);
  });

  it('chế độ cảm ứng giữ focus sau khi gửi', async () => {
    state().setDraft('chào');
    await submitChat(deps(immediateSender({ ok: true }), true));
    expect(blur).not.toHaveBeenCalled();
    expect(state().draft).toBe('');
  });

  it('chữ bị sửa trong lúc chờ ack → giữ chữ mới', async () => {
    const d = deferredSender();
    state().setDraft('tin một');
    const done = submitChat(deps(d.sender));
    state().setDraft('tin hai');
    d.resolve({ ok: true });
    await done;
    expect(state().draft).toBe('tin hai');
  });

  it('RATE_LIMITED: hạn = lúc nhận ack + retryAfterMs (thiếu thì cửa sổ) + 300 ms; giữ chữ', async () => {
    const d = deferredSender();
    state().setDraft('chào');
    let done = submitChat(deps(d.sender));
    clock = 50_040;
    d.resolve({ ok: false, code: 'RATE_LIMITED', retryAfterMs: 4_200 });
    await done;
    expect(state().notice).toEqual({ code: 'RATE_LIMITED', until: 50_040 + 4_200 + CHAT_LOCAL_RATE_MARGIN_MS });
    expect(state().draft).toBe('chào');
    expect(state().pending).toBe(false);

    done = submitChat(deps(d.sender));
    d.resolve({ ok: false, code: 'RATE_LIMITED' });
    await done;
    expect(state().notice).toEqual({
      code: 'RATE_LIMITED',
      until: 50_040 + CHAT_RATE_WINDOW_MS + CHAT_LOCAL_RATE_MARGIN_MS,
    });
  });

  it.each([
    ['CHAT_EMPTY', 'CHAT_EMPTY'],
    ['CHAT_TOO_LONG', 'CHAT_TOO_LONG'],
    ['OFFLINE', 'OFFLINE'],
    ['NOT_IN_GAME', 'OFFLINE'],
    ['TIMEOUT', 'SEND_FAILED'],
    ['UNKNOWN', 'SEND_FAILED'],
    ['INTERNAL', 'SEND_FAILED'],
    ['INVALID_PAYLOAD', 'SEND_FAILED'],
    ['CHAT_MUTED', 'SEND_FAILED'],
  ] as const)('ack lỗi %s → thông báo %s, giữ chữ, gửi đúng một lần', async (code, expected) => {
    const sender = immediateSender({ ok: false, code });
    state().setDraft('chào');
    await submitChat(deps(sender));
    expect(state().notice).toEqual({ code: expected, until: null });
    expect(state().draft).toBe('chào');
    expect(state().pending).toBe(false);
    expect(sender.sendChat).toHaveBeenCalledTimes(1);
  });

  it('sendChat ném lỗi (kiểm schema ở dev) → SEND_FAILED, không treo pending', async () => {
    const sender: ChatSender = { sendChat: () => Promise.reject(new Error('lỗi client')) };
    state().setDraft('chào');
    await submitChat(deps(sender));
    expect(state().notice).toEqual({ code: 'SEND_FAILED', until: null });
    expect(state().pending).toBe(false);
    expect(state().draft).toBe('chào');
  });

  it.each<[string, ChatSendResult]>([
    ['lỗi (socket đóng xoá ack)', { ok: false, code: 'TIMEOUT' }],
    ['ok', { ok: true }],
  ])('rời màn Game (reset) trong lúc chờ ack, ack %s → store phiên mới không bị ghi (A-307)', async (_name, result) => {
    const d = deferredSender();
    state().setDraft('tin cũ');
    const done = submitChat(deps(d.sender));
    expect(state().pending).toBe(true);
    state().reset(); // cleanup của màn Game: chạy ngay sau khi đóng socket, trước khi ack lỗi tới được submitChat
    // Phiên mới: gõ lại đúng chữ cũ và đang có thông báo riêng → ack cũ không được xoá chữ, đổi hay xoá thông báo.
    state().setDraft('tin cũ');
    state().setNotice({ code: 'OFFLINE', until: null });
    d.resolve(result);
    await done;
    expect(state()).toMatchObject({
      notice: { code: 'OFFLINE', until: null },
      pending: false,
      draft: 'tin cũ',
      generation: 1,
    });
  });

  it('ack cũ tới khi phiên mới đang chờ ack của chính nó → không mở khoá `pending`, không cho gửi trùng (A-307)', async () => {
    const stale = deferredSender();
    state().setDraft('tin cũ');
    const first = submitChat(deps(stale.sender));
    state().reset();
    const fresh = deferredSender();
    state().setDraft('tin mới');
    const second = submitChat(deps(fresh.sender));
    expect(fresh.sender.sendChat).toHaveBeenCalledWith('tin mới');
    expect(state()).toMatchObject({ pending: true, generation: 1 });

    stale.resolve({ ok: true });
    await first;
    expect(state()).toMatchObject({ pending: true, draft: 'tin mới', notice: null });
    await submitChat(deps(fresh.sender)); // vẫn đang chờ ack của tin mới → bỏ qua
    expect(fresh.sender.sendChat).toHaveBeenCalledTimes(1);

    fresh.resolve({ ok: true });
    await second;
    expect(state()).toMatchObject({ pending: false, draft: '' });
  });
});

describe('noticeCodeForFailure', () => {
  it('bảng mã', () => {
    expect(noticeCodeForFailure('RATE_LIMITED')).toBe('RATE_LIMITED');
    expect(noticeCodeForFailure('NOT_IN_GAME')).toBe('OFFLINE');
    expect(noticeCodeForFailure('TIMEOUT')).toBe('SEND_FAILED');
    expect(noticeCodeForFailure('SERVER_FULL')).toBe('SEND_FAILED');
  });
});

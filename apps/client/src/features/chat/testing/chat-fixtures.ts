// Dữ liệu và tiện ích cho test khung chat (jsdom): tin `chat:message`, đưa tin vào chat-store như app/game-session-chat
// (eid của mình lúc nhận, `performance.now()` lúc nhận), sender giả, trạng thái HUD "đã vào thế giới".
import type { ChatMessagePayload } from '@dw/shared';
import { act } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import type { ChatSender, ChatSendResult, ConnectionState } from '../../../net/game-socket-types';
import { chatStore } from '../../../state/chat-store';
import { hudStore } from '../../../state/hud-store';

export const SELF_EID = 7;
export const OTHER_EID = 12;

export function mapMessage(eid: number, name: string, text: string): ChatMessagePayload {
  return { channel: 'map', from: { eid, name }, text, ts: 1_700_000_000_000 };
}

export function systemMessage(text: string): ChatMessagePayload {
  return { channel: 'system', text, ts: 1_700_000_000_000 };
}

/** Như `wireChat`: push với eid của mình và `performance.now()` lúc nhận. */
export function receive(...payloads: ChatMessagePayload[]): void {
  act(() => {
    for (const p of payloads) chatStore.getState().push(p, { selfEid: SELF_EID, now: performance.now() });
  });
}

export type SendMock = Mock<(text: string) => Promise<ChatSendResult>>;

export function fakeSender(result: ChatSendResult = { ok: true }): ChatSender & { sendChat: SendMock } {
  return { sendChat: vi.fn((_text: string) => Promise.resolve(result)) };
}

/** HUD sau lần hiện thế giới đầu tiên, kết nối ở trạng thái `connection`. */
export function enterGame(connection: ConnectionState = 'active'): void {
  act(() => {
    const hud = hudStore.getState();
    hud.setConnection(connection, 0, performance.now());
    hud.setWorldShown(true);
  });
}

export function resetStores(): void {
  chatStore.getState().reset();
  hudStore.getState().reset();
}

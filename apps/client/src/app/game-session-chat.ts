// Nối khung chat với phiên chơi (P1-45; PROTOCOL.md mục 5.5, 5.14; A-307): tin `chat:message` vào chat-store (eid của
// mình lấy từ HUD lúc nhận, để đánh dấu tin của mình); ô nhập được focus/blur → khoá/mở phím di chuyển qua bridge nguồn
// 'chat' (nhân vật đứng yên, input vẫn đi với buttons = 0: TC-P1-CHAT-08). Lần gửi đang chờ tự kết thúc theo hạn ack;
// rời màn Game thì chat-store reset và kết quả ack của tin cũ bị bỏ (chat-controller.ts).
import type { GameEventMap, TypedEventBus } from '../game/bridge/game-events';
import type { GameSocketPort } from '../net/game-socket-types';
import type { ChatStore } from '../state/chat-store';
import type { HudStore } from '../state/hud-store';

/** Trả một hàm gỡ cả hai đăng ký. */
export function wireChat(
  socket: Pick<GameSocketPort, 'on'>,
  hud: HudStore,
  chat: ChatStore,
  bus: TypedEventBus<GameEventMap>,
): () => void {
  const offMessage = socket.on('chat:message', (p) =>
    chat.getState().push(p, { selfEid: hud.getState().self?.eid ?? null, now: performance.now() }),
  );
  const offTyping = chat.subscribe((s, prev) => {
    if (s.typing !== prev.typing) bus.emit('ui:keyboard-capture', { source: 'chat', captured: s.typing });
  });
  return () => {
    offMessage();
    offTyping();
  };
}

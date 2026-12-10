// Đường phát chat (ARCHITECTURE.md mục 5: "interface ChatBus với LocalChatBus (GĐ1)"). GĐ1 một tiến trình nên chỉ có
// LocalChatBus phát qua namespace `/game` của chính tiến trình; tách giao diện để sau này thay bằng bus nhiều tiến trình.
import type { ChatMessagePayload } from '@dw/shared';

export interface ChatBus {
  /** Mọi socket trong room `map:{instanceId}` (cả người gửi), không giới hạn AOI. */
  toRoom(room: string, message: ChatMessagePayload): void;
  /** Mọi socket `/game` của tiến trình (kênh system). */
  toAll(message: ChatMessagePayload): void;
}

export const CHAT_BUS = Symbol('CHAT_BUS');

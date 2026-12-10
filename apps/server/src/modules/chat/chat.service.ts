// Chat GĐ1 (D-11; PROTOCOL.md mục 5.5, 5.14, 11.4; A-10, A-103, A-293, A-294):
// - sendMap: chạy sau cổng trạng thái + rate limit (cửa sổ trượt trên entity) + zod của InboundPipeline; chuẩn hoá và
//   kiểm độ dài bằng `checkChatText` (CHAT_EMPTY/CHAT_TOO_LONG không tính vi phạm), phát `chat:message` kênh `map` tới
//   cả room của khu (gồm người gửi, không giới hạn AOI), `from` lấy từ entity của phiên, không bao giờ từ payload (D-32).
//   Không lưu lịch sử, không escape HTML (client hiển thị text thuần). Log `chat.send` chỉ có event, characterId, len.
// - announceToAll: kênh system — `system:notice` rồi bản chép `chat:message { channel: 'system' }` (chỉ kiểu
//   maintenance) tới mọi socket `/game` (báo tắt server, ARCHITECTURE.md mục 8.6 bước 1).
import { type AckErr, type AckOk, chatLength, checkChatText, type SystemNoticePayload } from '@dw/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { type AppConfig, InjectConfig } from '../../infra/config/app-config';
import { GAME_CLOCK, type GameClock, type PlayerEntity, systemChatEcho, WorldTransport } from '../world';
import { CHAT_BUS, type ChatBus } from './chat-bus';

@Injectable()
export class ChatService {
  private readonly logger = new Logger('ChatService');

  constructor(
    @Inject(CHAT_BUS) private readonly bus: ChatBus,
    private readonly transport: WorldTransport,
    @Inject(GAME_CLOCK) private readonly clock: GameClock,
    @InjectConfig() private readonly config: AppConfig,
  ) {}

  /** Sau cổng trạng thái + rate limit + zod. Không bao giờ throw; mã CHAT_* không tính vi phạm. */
  sendMap(e: PlayerEntity, rawText: string): AckOk | AckErr {
    if (e.lifecycle !== 'ACTIVE' || e.link === null || !e.readyReceived) return { ok: false, code: 'NOT_IN_GAME' }; // phòng thủ
    const checked = checkChatText(rawText, this.config.CHAT_MAX_LEN); // NFC, bỏ Cc/Cf, ≤ 2 dấu kết hợp, trim
    if (!checked.ok) return { ok: false, code: checked.code };
    this.bus.toRoom(e.instance.room, {
      channel: 'map',
      from: { eid: e.eid, name: e.profile.name },
      text: checked.text,
      ts: Date.now(),
    });
    e.lastActiveAt = this.clock.now(); // IDLE_TIMEOUT tính tin chat phát thành công (A-293)
    this.logger.log({
      msg: 'chat.send',
      event: 'chat:send',
      characterId: e.characterId,
      len: chatLength(checked.text),
    });
    return { ok: true };
  }

  /** Kênh system: `system:notice` rồi bản chép `chat:message` (chỉ kiểu maintenance) tới mọi socket `/game`. */
  announceToAll(notice: SystemNoticePayload): void {
    this.transport.nsp?.emit('system:notice', notice);
    const echo = systemChatEcho(notice, Date.now());
    if (echo !== null) this.bus.toAll(echo);
  }
}

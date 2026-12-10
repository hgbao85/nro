// ChatModule (ARCHITECTURE.md mục 5; P1-31): chat bản đồ và kênh system của GĐ1. Chỉ phụ thuộc world (entity, room,
// namespace qua WorldTransport); session gọi ChatService từ handler `chat:send` và khi tắt server.
import { Module } from '@nestjs/common';
import { WorldModule } from '../world';
import { CHAT_BUS } from './chat-bus';
import { ChatService } from './chat.service';
import { LocalChatBus } from './local-chat-bus';

@Module({
  imports: [WorldModule],
  providers: [{ provide: CHAT_BUS, useClass: LocalChatBus }, ChatService],
  exports: [ChatService],
})
export class ChatModule {}

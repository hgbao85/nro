// ChatBus của GĐ1 (một tiến trình): phát `chat:message` qua namespace `/game` mà WorldTransport giữ. Namespace chưa gắn
// (gateway chưa init, hoặc đã tắt) → không làm gì, không throw.
import type { ChatMessagePayload } from '@dw/shared';
import { Injectable } from '@nestjs/common';
import { WorldTransport } from '../world';
import type { ChatBus } from './chat-bus';

@Injectable()
export class LocalChatBus implements ChatBus {
  constructor(private readonly transport: WorldTransport) {}

  toRoom(room: string, message: ChatMessagePayload): void {
    this.transport.nsp?.to(room).emit('chat:message', message);
  }

  toAll(message: ChatMessagePayload): void {
    this.transport.nsp?.emit('chat:message', message);
  }
}

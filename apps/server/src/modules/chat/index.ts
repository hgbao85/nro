// Barrel của modules/chat: module khác (session, game-modules) chỉ import từ đây.
export { CHAT_BUS, type ChatBus } from './chat-bus';
export { ChatModule } from './chat.module';
export { ChatService } from './chat.service';

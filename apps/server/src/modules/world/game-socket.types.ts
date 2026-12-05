// Kiểu socket/namespace `/game` có kiểu event của `@dw/shared` (PROTOCOL.md mục 5). Đặt ở world (không ở session) để
// world dùng được mà không import session (S2.4: world không bao giờ phụ thuộc session).
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '@dw/shared';
import type { DefaultEventsMap, Namespace, Socket } from 'socket.io';

export type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;
export type GameNamespace = Namespace<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>;

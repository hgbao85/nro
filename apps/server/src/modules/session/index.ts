// Barrel của modules/session: module khác (app.factory, game-modules) chỉ import từ đây.
export { GameIoAdapter } from './game-io.adapter';
export { createOriginCheck, gameSocketOptions } from './game-socket.options';
export { SessionModule } from './session.module';

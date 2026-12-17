// Barrel của modules/session: module khác (app.factory, game-modules) chỉ import từ đây.
export { GameIoAdapter } from './game-io.adapter';
export { createOriginCheck, gameSocketOptions, gateAllowRequest } from './game-socket.options';
export { SessionModule } from './session.module';
export { ShutdownGate } from './shutdown-gate';
export { SHUTDOWN_UNSAVED_EXIT_CODE, ShutdownOutcome, shutdownExitCode } from './shutdown-outcome';
export { SHUTDOWN_NOTICE } from './socket-messages';

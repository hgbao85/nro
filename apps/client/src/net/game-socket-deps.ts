// Phụ thuộc tiêm vào GameSocket (C1.5): app/game-session.ts nối bản thật, test dùng bản giả (net/testing).
import type { SessionWelcomePayload } from '@dw/shared';
import type { RefreshFailureBranch } from './auth-client';
import type { AuthProvider, GameExit, GameIoSocket, Timers } from './game-socket-types';
import type { HandshakeAuthDeps } from './handshake-auth';

export interface GameSocketDeps {
  readonly characterId: string;
  readonly clientVersion: string;
  readonly createSocket: (auth: AuthProvider) => GameIoSocket;
  readonly auth: HandshakeAuthDeps & { clearAccessToken(): void };
  /** net/refresh-failure.handleRefreshFailure: tự đổi màn ở các nhánh không tạm thời. */
  readonly onRefreshFailure: (err: unknown) => RefreshFailureBranch;
  /** app: reloadOnceForNewVersion('handshake'); false = tab đã tải lại một lần (A-183). */
  readonly onVersionMismatch: () => boolean;
  /** app: xoá cờ tải lại 'handshake', đặt lại đồng hồ, bắt đầu ping, ghi HUD. */
  readonly onWelcome: (p: SessionWelcomePayload) => void;
  /** app/game-exit.routeGameExit. */
  readonly onExit: (exit: GameExit) => void;
  /** `kicked SERVER_SHUTDOWN` (sau đó tự nối lại): app ghi nguyên nhân cho lớp phủ "Máy chủ đang khởi động lại" (A-311). */
  readonly onServerShutdownKick: () => void;
  readonly timers: Timers;
  readonly random: () => number;
  readonly now: () => number;
  /** import.meta.env.DEV: kiểm payload S→C (chỉ log) và C→S (ném lỗi, bắt bug). */
  readonly devValidate: boolean;
}

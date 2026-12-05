// Đồng hồ đơn điệu (monotonic, ms) của game loop và mọi mốc thời gian trong RAM của world/movement/session
// (`mapEnterSentAt`, `lastActiveAt`, token bucket...). Test thay bằng đồng hồ giả qua token DI `GAME_CLOCK`.
// Không dùng cho thời điểm gửi ra client (`serverTime` là epoch, `Date.now()`).
import { performance } from 'node:perf_hooks';

export interface GameClock {
  /** ms đơn điệu, không lùi khi đổi giờ hệ thống. */
  now(): number;
}

export const GAME_CLOCK = Symbol('GAME_CLOCK');

export const realClock: GameClock = { now: () => performance.now() };

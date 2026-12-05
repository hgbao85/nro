// Payload `session:welcome` (PROTOCOL.md mục 5.7; S6.4): luôn là event S→C đầu tiên của mỗi kết nối. `tick` là số
// thực (A-195), `limits` lấy giá trị env thực tế để client áp cho chat và input.
import { PROTOCOL_VERSION, round2, type SessionWelcomePayload, TICK_RATE } from '@dw/shared';
import type { AppConfig } from '../../infra/config/app-config';
import type { SocketSession } from './socket-session';

export type WelcomeConfig = Pick<
  AppConfig,
  'SNAPSHOT_EVERY_N_TICKS' | 'CHAT_MAX_LEN' | 'CHAT_RATE_COUNT' | 'CHAT_RATE_WINDOW_MS' | 'INPUT_MAX_PER_SEC'
>;

export function buildSessionWelcome(
  session: SocketSession,
  tickFloat: number,
  config: WelcomeConfig,
): SessionWelcomePayload {
  const e = session.entity;
  return {
    protocolVersion: PROTOCOL_VERSION,
    serverTime: Date.now(),
    tick: round2(tickFloat),
    tickRate: TICK_RATE,
    snapshotEveryNTicks: config.SNAPSHOT_EVERY_N_TICKS,
    resumed: session.resumed,
    you: {
      eid: e.eid,
      characterId: e.characterId,
      name: e.profile.name,
      race: e.profile.race,
      level: e.level,
      appearance: e.profile.appearance,
    },
    limits: {
      chatMaxLen: config.CHAT_MAX_LEN,
      chatRateCount: config.CHAT_RATE_COUNT,
      chatRateWindowMs: config.CHAT_RATE_WINDOW_MS,
      inputMaxPerSec: config.INPUT_MAX_PER_SEC,
    },
  };
}

// `time:ping { clientTime }` → `time:pong` ngay trong handler (PROTOCOL.md mục 5.6, 5.16, 7.3; A-195): `clientTime`
// chỉ được trả lại nguyên vẹn, `serverTime` = Date.now(), `tick` số thực 2 chữ số thập phân.
import { round2 } from '@dw/shared';
import type { GameLoopService } from '../../world';
import type { C2SHandler } from '../c2s-handler';

export interface TimePingDeps {
  loop: Pick<GameLoopService, 'tickFloat'>;
}

export function createTimePingHandler(deps: TimePingDeps): C2SHandler<'time:ping'> {
  return (session, { clientTime }) => {
    session.socket.emit('time:pong', { clientTime, serverTime: Date.now(), tick: round2(deps.loop.tickFloat()) });
  };
}

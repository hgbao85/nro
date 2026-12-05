// `move:input [seq, buttons]` (PROTOCOL.md mục 5.3, 7.1–7.2; D-35): chỉ đưa vào hàng đợi, mô phỏng diễn ra trong tick.
// seq cũ/trùng → SEQ_INVALID (vi phạm); tràn hàng đợi bỏ input cũ nhất, không lỗi; nút khác 0 tính là hoạt động
// (IDLE_TIMEOUT, PROTOCOL.md mục 5.15).
import type { InputProcessor } from '../../movement';
import type { GameClock, MetricsService } from '../../world';
import type { C2SHandler } from '../c2s-handler';
import type { SessionControl } from '../socket-session';

export interface MoveInputDeps {
  input: InputProcessor;
  metrics: Pick<MetricsService, 'countInputQueueDrop'>;
  clock: GameClock;
  control: Pick<SessionControl, 'reject'>;
}

export function createMoveInputHandler(deps: MoveInputDeps): C2SHandler<'move:input'> {
  return (session, [seq, buttons]) => {
    const e = session.entity;
    if (e.lifecycle !== 'ACTIVE') return; // phòng thủ: cổng trạng thái đã bỏ input khi chưa ở trong map
    const r = deps.input.accept(e.input, seq, buttons);
    if (r.code !== null) deps.control.reject(session, 'SEQ_INVALID', 'move:input');
    if (r.droppedOldest) deps.metrics.countInputQueueDrop();
    if (r.active) e.lastActiveAt = deps.clock.now();
  };
}

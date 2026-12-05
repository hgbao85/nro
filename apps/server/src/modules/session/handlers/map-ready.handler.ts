// `map:ready { mapId, instanceId }` (PROTOCOL.md mục 5.4, D-29, D-36): WorldService kích hoạt entity và trả ack đồng bộ
// (MAP_MISMATCH không tính vi phạm); spawn/stats/thông báo/snapshot đi ở bước gửi của tick kế tiếp.
import type { GameClock, WorldService } from '../../world';
import { type C2SHandler, respond } from '../c2s-handler';

export interface MapReadyDeps {
  world: Pick<WorldService, 'handleMapReady'>;
  clock: GameClock;
}

export function createMapReadyHandler(deps: MapReadyDeps): C2SHandler<'map:ready'> {
  return (session, payload, ack) => {
    const res = deps.world.handleMapReady(session.entity, session, payload);
    respond(session, 'map:ready', ack, res, deps.clock.now());
  };
}

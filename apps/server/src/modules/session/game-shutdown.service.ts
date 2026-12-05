// Tắt server tối thiểu của M3 (ARCHITECTURE.md mục 8.6, D-02; P1-33 mở rộng mà không đổi thứ tự): ngừng nhận gỡ entity
// khi socket ngắt → dừng làm mới presence → dừng game loop → đưa bản chụp mọi entity vào hàng lưu → chờ lưu xong
// (≤ 10 s, log bản chưa lưu được) → ngắt mọi socket → xoá presence của tiến trình (trước khi Redis đóng). Nhờ vậy
// `app.close()` trong test không để lệnh ghi chạy đua với lúc Prisma ngắt kết nối.
import { type BeforeApplicationShutdown, Injectable, Logger } from '@nestjs/common';
import { GameLoopService, PersistenceService, WorldService, WorldTransport } from '../world';
import { PresenceService } from './presence.service';
import { SessionRegistry } from './session-registry';

const FLUSH_TIMEOUT_MS = 10_000;

@Injectable()
export class GameShutdownService implements BeforeApplicationShutdown {
  private readonly logger = new Logger('GameShutdownService');

  constructor(
    private readonly registry: SessionRegistry,
    private readonly presence: PresenceService,
    private readonly loop: GameLoopService,
    private readonly persistence: PersistenceService,
    private readonly world: WorldService,
    private readonly transport: WorldTransport,
  ) {}

  async beforeApplicationShutdown(): Promise<void> {
    this.registry.shuttingDown = true;
    this.presence.stopRefresh();
    this.loop.stop();
    this.world.forEachEntity((e) => this.persistence.enqueue(this.world.snapshotFor(e)));
    const unsaved = await this.persistence.flushAll(FLUSH_TIMEOUT_MS);
    for (const s of unsaved) this.logger.warn({ msg: 'persistence.unsaved_on_shutdown', characterId: s.characterId });
    this.transport.nsp?.disconnectSockets(true);
    await this.presence.removeAllOwned();
  }
}

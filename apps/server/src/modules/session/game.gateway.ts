// Gateway namespace `/game` (PROTOCOL.md mục 1.4, 2.2; ARCHITECTURE.md AR-07): middleware handshake đăng ký trong
// `afterInit` (mọi transport đi qua cùng middleware), gắn namespace cho WorldTransport, và giao sự kiện `connection`
// cho SessionLifecycle. Không có `@SubscribeMessage`: mọi gói C→S đi qua InboundPipeline. Metrics dev bắt đầu đo byte
// của socket ngay trước SessionLifecycle để `session:welcome`/`map:enter` được tính (P1-35, chỉ development).
import { SOCKET_NAMESPACE } from '@dw/shared';
import { type OnGatewayConnection, type OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import { type GameNamespace, type GameSocket, MetricsService, WorldTransport } from '../world';
import { HandshakeService } from './handshake.service';
import { SessionLifecycle } from './session-lifecycle.service';

@WebSocketGateway({ namespace: SOCKET_NAMESPACE })
export class GameGateway implements OnGatewayInit<GameNamespace>, OnGatewayConnection<GameSocket> {
  constructor(
    private readonly handshake: HandshakeService,
    private readonly transport: WorldTransport,
    private readonly lifecycle: SessionLifecycle,
    private readonly metrics: MetricsService,
  ) {}

  afterInit(nsp: GameNamespace): void {
    nsp.use((socket, next) => {
      void this.handshake.run(socket, next);
    });
    this.transport.attach(nsp);
  }

  handleConnection(socket: GameSocket): void {
    this.metrics.trackSocket(socket);
    this.lifecycle.onConnected(socket);
  }
}

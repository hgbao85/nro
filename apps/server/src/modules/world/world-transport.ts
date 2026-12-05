// Giữ namespace `/game` cho world (phát theo room, đếm socket, ngắt hết lúc tắt server) mà world không phải import
// gateway của session. GameGateway gọi `attach(nsp)` trong `afterInit`.
import { Injectable } from '@nestjs/common';
import type { GameNamespace } from './game-socket.types';

@Injectable()
export class WorldTransport {
  private namespace: GameNamespace | null = null;

  attach(nsp: GameNamespace): void {
    this.namespace = nsp;
  }

  get nsp(): GameNamespace | null {
    return this.namespace;
  }

  socketCount(): number {
    return this.namespace?.sockets.size ?? 0;
  }
}

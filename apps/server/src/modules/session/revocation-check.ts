// Bước 4 của handshake (PROTOCOL.md mục 2.2): phiên đã thu hồi? Thứ tự: sid đang chờ ghi Redis trong RAM
// (PendingRevocations, A-181) → AUTH_INVALID; vừa khởi động mà danh sách thu hồi chưa nạp lại xong và token cấp trước
// lúc khởi động → INTERNAL (tương đương 503 của REST); Redis chưa sẵn sàng → INTERNAL; key `auth:revoked:sid:{sid}`
// có → AUTH_INVALID; Redis lỗi → INTERNAL (fail-closed, A-51). Thu hồi xảy ra sau bước này mà trước lúc gắn socket
// được bắt ở đoạn đồng bộ của bước 10 (HandshakeTombstones, A-272).
import { Injectable } from '@nestjs/common';
import { RedisService } from '../../infra/redis';
import { PendingRevocations, revokedSessionKey } from '../auth';
import { HandshakeRejection } from './handshake-rejection';

@Injectable()
export class SessionRevocationCheck {
  constructor(
    private readonly pending: PendingRevocations,
    private readonly redis: RedisService,
  ) {}

  async assertActive(sid: string, issuedAtSec: number): Promise<void> {
    if (this.pending.has(sid)) throw new HandshakeRejection('AUTH_INVALID');
    if (this.pending.awaitingReload(issuedAtSec)) throw new HandshakeRejection('INTERNAL');
    if (!this.redis.isReady) throw new HandshakeRejection('INTERNAL');
    let exists: number;
    try {
      exists = await this.redis.client.exists(revokedSessionKey(sid));
    } catch {
      throw new HandshakeRejection('INTERNAL');
    }
    if (exists === 1) throw new HandshakeRejection('AUTH_INVALID');
  }
}

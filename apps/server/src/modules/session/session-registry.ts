// Danh bạ phiên socket trong RAM của tiến trình (một tiến trình GĐ1): theo socket.id, theo tài khoản và theo sid
// (SessionRevoked kick mọi socket của sid, D-30). `shuttingDown` bật khi tắt server: handler disconnect không gỡ entity.
import { Injectable } from '@nestjs/common';
import type { SocketSession } from './socket-session';

@Injectable()
export class SessionRegistry {
  private readonly bySocket = new Map<string, SocketSession>();
  private readonly byAccount = new Map<string, Set<SocketSession>>();
  shuttingDown = false;

  add(s: SocketSession): void {
    this.bySocket.set(s.socket.id, s);
    let set = this.byAccount.get(s.accountId);
    if (set === undefined) {
      set = new Set();
      this.byAccount.set(s.accountId, set);
    }
    set.add(s);
  }

  remove(s: SocketSession): void {
    if (this.bySocket.get(s.socket.id) === s) this.bySocket.delete(s.socket.id);
    const set = this.byAccount.get(s.accountId);
    if (set === undefined) return;
    set.delete(s);
    if (set.size === 0) this.byAccount.delete(s.accountId);
  }

  get(socketId: string): SocketSession | undefined {
    return this.bySocket.get(socketId);
  }

  /** Phiên mới nhất chưa bị thay thế của tài khoản (D-10: tối đa một). */
  currentForAccount(accountId: string): SocketSession | undefined {
    let current: SocketSession | undefined;
    for (const s of this.byAccount.get(accountId) ?? []) if (!s.superseded) current = s;
    return current;
  }

  forSid(sid: string): readonly SocketSession[] {
    return [...this.bySocket.values()].filter((s) => s.sid === sid);
  }

  all(): IterableIterator<SocketSession> {
    return this.bySocket.values();
  }

  get size(): number {
    return this.bySocket.size;
  }
}

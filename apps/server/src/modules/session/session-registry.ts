// Danh bạ phiên socket trong RAM của tiến trình (một tiến trình GĐ1): theo socket.id, theo tài khoản và theo sid
// (SessionRevoked kick mọi socket của sid, D-30). Thêm sổ nhân vật đang LINKDEAD không socket → sid/tài khoản của socket
// vừa mất (A-290): giữ tới khi entity được gắn socket mới (`forgetDetached` ở bước 10) hoặc bị gỡ (`world.onLeave`).
// Trạng thái đang tắt server nằm ở ShutdownGate.
import { Injectable } from '@nestjs/common';
import type { SocketSession } from './socket-session';

interface DetachedOwner {
  sid: string;
  accountId: string;
}

@Injectable()
export class SessionRegistry {
  private readonly bySocket = new Map<string, SocketSession>();
  private readonly byAccount = new Map<string, Set<SocketSession>>();
  private readonly detachedByCharacter = new Map<string, DetachedOwner>();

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

  /** Entity của phiên vừa vào LINKDEAD không socket: nhớ sid để SessionRevoked gỡ được (A-290). */
  rememberDetached(s: SocketSession): void {
    this.detachedByCharacter.set(s.characterId, { sid: s.sid, accountId: s.accountId });
  }

  forgetDetached(characterId: string): void {
    this.detachedByCharacter.delete(characterId);
  }

  /** Nhân vật đang LINKDEAD không socket mà socket cuối thuộc `sid`. */
  detachedCharactersOfSid(sid: string): readonly string[] {
    const out: string[] = [];
    for (const [characterId, owner] of this.detachedByCharacter) if (owner.sid === sid) out.push(characterId);
    return out;
  }
}

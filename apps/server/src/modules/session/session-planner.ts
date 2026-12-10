// Bước 8 của handshake: lập kế hoạch từ dữ liệu RAM (PROTOCOL.md mục 2.2, 8.5; A-197, A-287). Hàm thuần.
// - resume: nhân vật được chọn còn entity trong RAM (có socket, LINKDEAD hay LOADING không socket, kể cả đã quá
//   `linkdeadUntil` mà bước gỡ hết hạn chưa chạy vì handshake này giữ khoá tài khoản): RAM là nguồn đúng
//   (ARCHITECTURE.md mục 12 quy tắc 1), takeover ở đây sẽ nạp lại dòng DB cũ hơn RAM;
// - takeover: tài khoản còn socket hoặc entity khác → đá socket cũ, lưu và gỡ mọi entity của tài khoản;
// - fresh: còn lại.
import type { PlayerEntity } from '../world';
import type { SocketSession } from './socket-session';

export type SessionPlan =
  | { kind: 'resume'; entity: PlayerEntity; previous: SocketSession | undefined }
  | { kind: 'fresh' | 'takeover'; previous: SocketSession | undefined; evictEntities: readonly PlayerEntity[] };

export interface PlanInput {
  accountId: string;
  characterId: string;
  /** `registry.currentForAccount(accountId)`. */
  current: SocketSession | undefined;
  /** `world.findByAccount(accountId)`. */
  entities: readonly PlayerEntity[];
}

export function planSession(i: PlanInput): SessionPlan {
  const e = i.entities.find((x) => x.characterId === i.characterId);
  if (e !== undefined) return { kind: 'resume', entity: e, previous: i.current };
  if (i.current !== undefined || i.entities.length > 0) {
    return { kind: 'takeover', previous: i.current, evictEntities: [...i.entities] };
  }
  return { kind: 'fresh', previous: undefined, evictEntities: [] };
}

/** Hai kế hoạch có cùng loại, cùng socket cũ, cùng entity đích (resume) hoặc cùng tập entity bị gỡ (S6.1 bước 6). */
export function samePlan(a: SessionPlan, b: SessionPlan): boolean {
  if (a.kind !== b.kind || a.previous !== b.previous) return false;
  if (a.kind === 'resume') return b.kind === 'resume' && a.entity === b.entity;
  if (b.kind === 'resume') return false;
  return a.evictEntities.length === b.evictEntities.length && a.evictEntities.every((e) => b.evictEntities.includes(e));
}

/** Entity sắp bị gỡ (để trừ chỗ khi kiểm sức chứa); resume không gỡ gì. */
export function evictedBy(plan: SessionPlan): readonly PlayerEntity[] {
  return plan.kind === 'resume' ? [] : plan.evictEntities;
}

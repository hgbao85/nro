// Toast `system:notice` (PROTOCOL.md mục 5.14): chữ do server soạn, hiển thị nguyên văn (A-15); mặc định 5000 ms nếu
// không có `ttlMs`; tối đa 3 toast cùng lúc (cái cũ nhất bị bỏ). `kind` lạ (server mới hơn) vẫn hiện như `info`
// (PROTOCOL.md mục 13). features/system-notice đọc qua hook và gọi `prune` để tự ẩn.
import type { SystemNoticePayload } from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';

export const NOTICE_DEFAULT_TTL_MS = 5_000;
export const NOTICE_MAX_VISIBLE = 3;

export interface ToastItem {
  readonly id: number;
  /** `SystemNoticeKind`, hoặc giá trị lạ (hiển thị như info). */
  readonly kind: string;
  readonly text: string;
  readonly expiresAt: number;
}

export interface SystemNoticeState {
  items: readonly ToastItem[];
}

export interface SystemNoticeActions {
  push(p: SystemNoticePayload, now: number): void;
  dismiss(id: number): void;
  prune(now: number): void;
  reset(): void;
}

export type SystemNoticeStoreState = SystemNoticeState & SystemNoticeActions;
export type SystemNoticeStore = StoreApi<SystemNoticeStoreState>;

/** `ttlMs` hợp lệ (số dương hữu hạn) thì dùng, không thì mặc định. */
function ttlOf(p: SystemNoticePayload): number {
  const ttl: unknown = p.ttlMs;
  return typeof ttl === 'number' && Number.isFinite(ttl) && ttl > 0 ? ttl : NOTICE_DEFAULT_TTL_MS;
}

export function createSystemNoticeStore(): SystemNoticeStore {
  let nextId = 1; // không đặt lại khi reset: id dùng làm React key
  return createStore<SystemNoticeStoreState>()((set) => ({
    items: [],
    push: (p, now) => {
      const text: unknown = p.text;
      const kind: unknown = p.kind;
      if (typeof text !== 'string' || text.length === 0) return;
      const item: ToastItem = {
        id: nextId,
        kind: typeof kind === 'string' ? kind : 'info',
        text,
        expiresAt: now + ttlOf(p),
      };
      nextId += 1;
      set((s) => ({ items: [...s.items, item].slice(-NOTICE_MAX_VISIBLE) }));
    },
    dismiss: (id) => set((s) => (s.items.some((t) => t.id === id) ? { items: s.items.filter((t) => t.id !== id) } : s)),
    prune: (now) =>
      set((s) => (s.items.some((t) => t.expiresAt <= now) ? { items: s.items.filter((t) => t.expiresAt > now) } : s)),
    reset: () => set({ items: [] }),
  }));
}

export const systemNoticeStore = createSystemNoticeStore();

// Phiên đăng nhập của tab (ARCHITECTURE.md mục 6.3): access token CHỈ nằm trong RAM (A-48), không localStorage,
// không sessionStorage. `tabAccountId` là tài khoản mà tab này đã đăng nhập, dùng để phát hiện đổi tài khoản (D-27).
import type { AccountDto } from '@dw/shared';
import { createStore, type StoreApi } from 'zustand/vanilla';

export interface SessionState {
  accessToken: string | null;
  /** Mốc hết hạn ước lượng theo đồng hồ của tab (epoch ms), tính từ thời hạn sống của JWT. */
  accessTokenExpiresAt: number | null;
  account: AccountDto | null;
  tabAccountId: string | null;
}

export interface SessionActions {
  setSession(accessToken: string, account: AccountDto, expiresAt: number): void;
  clearSession(): void;
}

export type SessionStoreState = SessionState & SessionActions;
export type SessionStore = StoreApi<SessionStoreState>;

const EMPTY_SESSION: SessionState = {
  accessToken: null,
  accessTokenExpiresAt: null,
  account: null,
  tabAccountId: null,
};

export function createSessionStore(): SessionStore {
  return createStore<SessionStoreState>()((set) => ({
    ...EMPTY_SESSION,
    setSession: (accessToken, account, expiresAt) =>
      set({ accessToken, account, accessTokenExpiresAt: expiresAt, tabAccountId: account.id }),
    clearSession: () => set({ ...EMPTY_SESSION }),
  }));
}

export const sessionStore = createSessionStore();

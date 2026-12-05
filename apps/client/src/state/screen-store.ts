// Router màn hình của client (ARCHITECTURE.md mục 6.2): Boot → Login → CharacterSelect → Game, cộng các màn phụ.
// Store vanilla để cả React (app/) lẫn net/ (phân nhánh refresh lỗi) và game/ (M3) cùng đổi màn được.
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { GameNoticeCode } from '../net/game-socket-types';

export type ScreenId =
  | 'boot'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'reset-password'
  | 'maintenance'
  | 'character-select'
  | 'character-create'
  | 'game';

/** Thông báo hiện ở màn đích sau khi đổi màn; chữ hiển thị nằm ở `vi.notice`. */
export type ScreenNotice =
  | 'ACCOUNT_BANNED'
  | 'ACCOUNT_CHANGED'
  | 'SESSION_EXPIRED'
  | 'PASSWORD_RESET_DONE'
  | 'RESET_EMAIL_SENT'
  | 'LOGGED_OUT'
  /** Từ màn Game về Chọn nhân vật (A-222); khoá cố ý khác tên mã lỗi REST để `vi` không trùng mã. */
  | GameNoticeCode;

export interface ScreenOptions {
  notice?: ScreenNotice | null;
  /** Token đặt lại mật khẩu đọc từ URL `/reset-password?token=…` (PROTOCOL.md mục 10.5). */
  resetToken?: string | null;
}

export interface ScreenState {
  screen: ScreenId;
  notice: ScreenNotice | null;
  resetToken: string | null;
}

export interface ScreenActions {
  showScreen(screen: ScreenId, options?: ScreenOptions): void;
  clearNotice(): void;
}

export type ScreenStoreState = ScreenState & ScreenActions;
export type ScreenStore = StoreApi<ScreenStoreState>;

export function createScreenStore(initial: ScreenId = 'boot'): ScreenStore {
  return createStore<ScreenStoreState>()((set) => ({
    screen: initial,
    notice: null,
    resetToken: null,
    showScreen: (screen, options = {}) =>
      set({ screen, notice: options.notice ?? null, resetToken: options.resetToken ?? null }),
    clearNotice: () => set({ notice: null }),
  }));
}

export const screenStore = createScreenStore();

export const showScreen = (screen: ScreenId, options?: ScreenOptions): void =>
  screenStore.getState().showScreen(screen, options);

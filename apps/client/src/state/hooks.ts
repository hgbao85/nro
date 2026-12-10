// Hook React đọc các store vanilla (AR-02). Selector phải trả giá trị có sẵn trong store (không tạo object mới mỗi
// lần gọi), nếu không React sẽ render lại vô hạn.
import { useStore } from 'zustand';
import { characterStore, type CharacterStoreState } from './character-store';
import { chatStore, type ChatStoreState } from './chat-store';
import { hudStore, type HudStoreState } from './hud-store';
import { screenStore, type ScreenStoreState } from './screen-store';
import { sessionStore, type SessionStoreState } from './session-store';
import { settingsStore, type SettingsStoreState } from './settings-store';
import { statusStore, type StatusStoreState } from './status-store';
import { systemNoticeStore, type SystemNoticeStoreState } from './system-notice-store';

export const useScreenStore = <T>(selector: (s: ScreenStoreState) => T): T => useStore(screenStore, selector);
export const useSessionStore = <T>(selector: (s: SessionStoreState) => T): T => useStore(sessionStore, selector);
export const useCharacterStore = <T>(selector: (s: CharacterStoreState) => T): T => useStore(characterStore, selector);
export const useStatusStore = <T>(selector: (s: StatusStoreState) => T): T => useStore(statusStore, selector);
export const useHudStore = <T>(selector: (s: HudStoreState) => T): T => useStore(hudStore, selector);
export const useSystemNoticeStore = <T>(selector: (s: SystemNoticeStoreState) => T): T =>
  useStore(systemNoticeStore, selector);
export const useSettingsStore = <T>(selector: (s: SettingsStoreState) => T): T => useStore(settingsStore, selector);
export const useChatStore = <T>(selector: (s: ChatStoreState) => T): T => useStore(chatStore, selector);

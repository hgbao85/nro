// Cài đặt người chơi (A-215, D-45, ARCHITECTURE.md mục 6.3): âm lượng nhạc nền và hiệu ứng (0..1, hai kênh gain
// riêng), hiện tên, chế độ điều khiển. Âm thanh và chế độ cảm ứng đọc ở đây; cửa sổ Cài đặt (P1-46) ghi trực tiếp vào
// store, app/game-session.ts phát `ui:settings` cho game. Lưu localStorage, đọc/ghi trong try/catch (bị chặn ở chế độ
// riêng tư thì chỉ giữ RAM).
// Không xoá khi đăng xuất: là cài đặt của trình duyệt, không gắn với tài khoản.
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  clampVolume,
  parseStoredSettings,
  serializeSettings,
  SETTINGS_STORAGE_KEY,
  type ControlMode,
  type SettingsState,
} from './settings-schema';

export { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, type ControlMode, type SettingsState } from './settings-schema';

export interface SettingsActions {
  setMusicVolume(v: number): void;
  setSfxVolume(v: number): void;
  setShowNames(b: boolean): void;
  setControlMode(m: ControlMode): void;
}

export type SettingsStoreState = SettingsState & SettingsActions;
export type SettingsStore = StoreApi<SettingsStoreState>;

export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

function browserStorage(): SettingsStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // bị chặn (chế độ riêng tư, chính sách trình duyệt)
  }
}

function load(storage: SettingsStorage | null): SettingsState {
  try {
    return parseStoredSettings(storage?.getItem(SETTINGS_STORAGE_KEY) ?? null);
  } catch {
    return parseStoredSettings(null);
  }
}

function save(storage: SettingsStorage | null, s: SettingsState): void {
  try {
    storage?.setItem(SETTINGS_STORAGE_KEY, serializeSettings(s));
  } catch {
    // hết quota hoặc bị chặn: cài đặt chỉ còn trong RAM tới khi đóng tab
  }
}

const pick = (s: SettingsState): SettingsState => ({
  musicVolume: s.musicVolume,
  sfxVolume: s.sfxVolume,
  showNames: s.showNames,
  controlMode: s.controlMode,
});

export function createSettingsStore(storage: SettingsStorage | null = browserStorage()): SettingsStore {
  const store = createStore<SettingsStoreState>()((set) => ({
    ...load(storage),
    setMusicVolume: (v) => set({ musicVolume: clampVolume(v) }),
    setSfxVolume: (v) => set({ sfxVolume: clampVolume(v) }),
    setShowNames: (showNames) => set({ showNames }),
    setControlMode: (controlMode) => set({ controlMode }),
  }));
  store.subscribe((s, prev) => {
    if (
      s.musicVolume !== prev.musicVolume ||
      s.sfxVolume !== prev.sfxVolume ||
      s.showNames !== prev.showNames ||
      s.controlMode !== prev.controlMode
    ) {
      save(storage, pick(s));
    }
  });
  return store;
}

export const settingsStore = createSettingsStore();

/** Ba giá trị mà game (Phaser) cần lúc khởi động (`GameDeps.settings`). */
export function readGameSettings(): Pick<SettingsState, 'musicVolume' | 'sfxVolume' | 'showNames'> {
  const s = settingsStore.getState();
  return { musicVolume: s.musicVolume, sfxVolume: s.sfxVolume, showNames: s.showNames };
}

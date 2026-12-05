// Dạng lưu của cài đặt người chơi (A-215, D-45): JSON `{ v: 1, musicVolume, sfxVolume, showNames, controlMode }` trong
// localStorage `dw:settings`. Kiểm chặt như schema `.strict()`: thiếu trường, thừa trường, sai kiểu hay `v` khác 1 → bỏ
// cả bản lưu, dùng mặc định. Âm lượng ngoài 0..1 thì kẹp lại (không bỏ). Client không phụ thuộc trực tiếp vào zod
// (chỉ dùng qua @dw/shared) nên bộ kiểm viết tay, cùng ngữ nghĩa.

export type ControlMode = 'auto' | 'pc' | 'mobile';

export interface SettingsState {
  musicVolume: number;
  sfxVolume: number;
  showNames: boolean;
  controlMode: ControlMode;
}

export const SETTINGS_STORAGE_KEY = 'dw:settings';
export const SETTINGS_FORMAT_VERSION = 1;

export const DEFAULT_SETTINGS: SettingsState = {
  musicVolume: 0.5,
  sfxVolume: 0.8,
  showNames: true,
  controlMode: 'auto',
};

const CONTROL_MODES: readonly ControlMode[] = ['auto', 'pc', 'mobile'];
const STORED_KEYS = ['v', 'musicVolume', 'sfxVolume', 'showNames', 'controlMode'] as const;

/** Kẹp âm lượng về 0..1; không phải số hữu hạn → 0. */
export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

const isControlMode = (value: unknown): value is ControlMode =>
  typeof value === 'string' && (CONTROL_MODES as readonly string[]).includes(value);

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Kiểm một giá trị đã `JSON.parse`; sai dạng → null. */
export function readStoredSettings(value: unknown): SettingsState | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== STORED_KEYS.length || !STORED_KEYS.every((k) => Object.hasOwn(record, k))) return null;
  const { v, musicVolume, sfxVolume, showNames, controlMode } = record;
  if (v !== SETTINGS_FORMAT_VERSION) return null;
  if (!isFiniteNumber(musicVolume) || !isFiniteNumber(sfxVolume)) return null;
  if (typeof showNames !== 'boolean' || !isControlMode(controlMode)) return null;
  return { musicVolume: clampVolume(musicVolume), sfxVolume: clampVolume(sfxVolume), showNames, controlMode };
}

/** Chuỗi trong localStorage → cài đặt; null, JSON hỏng hoặc sai dạng → bản sao mặc định. */
export function parseStoredSettings(raw: string | null): SettingsState {
  if (raw === null) return { ...DEFAULT_SETTINGS };
  try {
    return readStoredSettings(JSON.parse(raw) as unknown) ?? { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function serializeSettings(s: SettingsState): string {
  return JSON.stringify({
    v: SETTINGS_FORMAT_VERSION,
    musicVolume: clampVolume(s.musicVolume),
    sfxVolume: clampVolume(s.sfxVolume),
    showNames: s.showNames,
    controlMode: s.controlMode,
  });
}

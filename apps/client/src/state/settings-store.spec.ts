// A-215, D-45: mặc định, lưu/đọc localStorage `dw:settings` (JSON có v: 1, kiểm chặt), JSON hỏng, ngoài 0..1,
// storage ném lỗi.
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseStoredSettings, SETTINGS_STORAGE_KEY } from './settings-schema';
import { createSettingsStore, type SettingsStorage } from './settings-store';

function memoryStorage(initial?: string): SettingsStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(SETTINGS_STORAGE_KEY, initial);
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const values = (s: ReturnType<ReturnType<typeof createSettingsStore>['getState']>) => ({
  musicVolume: s.musicVolume,
  sfxVolume: s.sfxVolume,
  showNames: s.showNames,
  controlMode: s.controlMode,
});

describe('settings-store', () => {
  it('mặc định: nhạc 0,5, hiệu ứng 0,8, hiện tên, auto', () => {
    expect(DEFAULT_SETTINGS).toEqual({ musicVolume: 0.5, sfxVolume: 0.8, showNames: true, controlMode: 'auto' });
    expect(values(createSettingsStore(memoryStorage()).getState())).toEqual(DEFAULT_SETTINGS);
    expect(values(createSettingsStore(null).getState())).toEqual(DEFAULT_SETTINGS);
  });

  it('đổi giá trị thì ghi JSON có v: 1; lần tạo store sau đọc lại đúng', () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    store.getState().setMusicVolume(0.25);
    store.getState().setSfxVolume(0);
    store.getState().setShowNames(false);
    store.getState().setControlMode('mobile');
    expect(JSON.parse(storage.data.get(SETTINGS_STORAGE_KEY) ?? 'null')).toEqual({
      v: 1,
      musicVolume: 0.25,
      sfxVolume: 0,
      showNames: false,
      controlMode: 'mobile',
    });
    expect(values(createSettingsStore(storage).getState())).toEqual({
      musicVolume: 0.25,
      sfxVolume: 0,
      showNames: false,
      controlMode: 'mobile',
    });
  });

  it('âm lượng ngoài 0..1 bị kẹp khi đặt và khi đọc', () => {
    const store = createSettingsStore(memoryStorage());
    store.getState().setMusicVolume(1.7);
    store.getState().setSfxVolume(-3);
    expect(store.getState().musicVolume).toBe(1);
    expect(store.getState().sfxVolume).toBe(0);
    store.getState().setMusicVolume(Number.NaN);
    expect(store.getState().musicVolume).toBe(0);
    const stored = JSON.stringify({ v: 1, musicVolume: 5, sfxVolume: -1, showNames: true, controlMode: 'pc' });
    expect(parseStoredSettings(stored)).toEqual({ musicVolume: 1, sfxVolume: 0, showNames: true, controlMode: 'pc' });
  });

  it.each([
    ['JSON hỏng', '{nope'],
    ['không phải object', '[1,2]'],
    ['sai phiên bản', JSON.stringify({ v: 2, musicVolume: 1, sfxVolume: 1, showNames: true, controlMode: 'pc' })],
    ['thiếu trường', JSON.stringify({ v: 1, musicVolume: 1, sfxVolume: 1, showNames: true })],
    ['thừa trường', JSON.stringify({ v: 1, musicVolume: 1, sfxVolume: 1, showNames: true, controlMode: 'pc', x: 1 })],
    ['sai kiểu', JSON.stringify({ v: 1, musicVolume: '1', sfxVolume: 1, showNames: true, controlMode: 'pc' })],
    ['chế độ lạ', JSON.stringify({ v: 1, musicVolume: 1, sfxVolume: 1, showNames: true, controlMode: 'tv' })],
  ])('%s → mặc định', (_label, raw) => {
    expect(values(createSettingsStore(memoryStorage(raw)).getState())).toEqual(DEFAULT_SETTINGS);
  });

  it('storage ném lỗi khi đọc và ghi → dùng mặc định, đổi vẫn có hiệu lực trong RAM', () => {
    const throwing: SettingsStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const store = createSettingsStore(throwing);
    expect(values(store.getState())).toEqual(DEFAULT_SETTINGS);
    expect(() => store.getState().setSfxVolume(0.3)).not.toThrow();
    expect(store.getState().sfxVolume).toBe(0.3);
  });

  it('không ghi lại khi giá trị không đổi', () => {
    const storage = memoryStorage();
    const store = createSettingsStore(storage);
    store.getState().setShowNames(true);
    expect(storage.data.has(SETTINGS_STORAGE_KEY)).toBe(false);
  });
});

// PROTOCOL.md mục 13 bước 2: so bản client với minClientVersion theo semver trước khi đăng nhập; mục 2.3: tải lại
// đúng một lần (cờ sessionStorage).
import { PROTOCOL_VERSION } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { CLIENT_VERSION, compareVersions, isBundleOutdated, isClientOutdated } from './client-version';
import {
  clearVersionReloadFlag,
  type FlagStorage,
  reloadOnceForNewVersion,
  VERSION_RELOAD_FLAG,
} from './version-reload';

function memoryStorage(): FlagStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('client-version', () => {
  it('VITE_APP_VERSION có trong bundle, dạng x.y.z (vite.config.ts gắn từ package.json, config/app-version.ts)', () => {
    expect(CLIENT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('so semver theo từng phần số, không theo chuỗi', () => {
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.9.0', '0.10.0')).toBeLessThan(0);
    expect(compareVersions('1.0.0', '0.99.99')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBeNull();
    expect(isClientOutdated('0.1.0', '0.2.0')).toBe(true);
    expect(isClientOutdated('0.2.0', '0.2.0')).toBe(false);
    expect(isClientOutdated('0.1.0', 'abc')).toBe(false); // sai dạng: không chặn ở client
  });

  it('bundle cũ khi khác protocolVersion của server hoặc thấp hơn minClientVersion (A-183)', () => {
    const bundle = { version: '0.2.0', protocolVersion: 3 };
    expect(isBundleOutdated({ protocolVersion: 3, minClientVersion: '0.2.0' }, bundle)).toBe(false);
    expect(isBundleOutdated({ protocolVersion: 4, minClientVersion: '0.1.0' }, bundle)).toBe(true); // chỉ khác protocol
    expect(isBundleOutdated({ protocolVersion: 2, minClientVersion: '0.1.0' }, bundle)).toBe(true);
    expect(isBundleOutdated({ protocolVersion: 3, minClientVersion: '0.3.0' }, bundle)).toBe(true);
    expect(isBundleOutdated({ protocolVersion: PROTOCOL_VERSION, minClientVersion: CLIENT_VERSION })).toBe(false);
  });
});

describe('reloadOnceForNewVersion', () => {
  it('tải lại đúng một lần mỗi tab; nguồn tự xoá cờ của mình thì lần nâng bản sau lại tải được', () => {
    const storage = memoryStorage();
    let reloads = 0;
    const deps = { storage, reload: () => void (reloads += 1) };
    expect(reloadOnceForNewVersion('boot', deps)).toBe(true);
    expect(storage.data.get(VERSION_RELOAD_FLAG)).toBe('boot');
    expect(reloadOnceForNewVersion('boot', deps)).toBe(false);
    expect(reloadOnceForNewVersion('handshake', deps)).toBe(false); // tab đã tải lại một lần
    expect(reloads).toBe(1);
    clearVersionReloadFlag('boot', storage);
    expect(reloadOnceForNewVersion('boot', deps)).toBe(true);
    expect(reloads).toBe(2);
  });

  it('Boot đạt không xoá cờ do PROTOCOL_MISMATCH đặt: lần lỗi thứ hai tới được màn báo lỗi (PROTOCOL.md mục 2.3)', () => {
    const storage = memoryStorage();
    let reloads = 0;
    const deps = { storage, reload: () => void (reloads += 1) };
    expect(reloadOnceForNewVersion('handshake', deps)).toBe(true);
    clearVersionReloadFlag('boot', storage); // Boot sau khi tải lại: kiểm bản đạt
    expect(storage.data.get(VERSION_RELOAD_FLAG)).toBe('handshake');
    expect(reloadOnceForNewVersion('handshake', deps)).toBe(false); // vẫn PROTOCOL_MISMATCH → màn báo lỗi
    expect(reloads).toBe(1);
    clearVersionReloadFlag('handshake', storage); // sau session:welcome
    expect(storage.data.has(VERSION_RELOAD_FLAG)).toBe(false);
  });

  it('không có sessionStorage → không tự tải lại (không chống được vòng lặp)', () => {
    let reloads = 0;
    expect(reloadOnceForNewVersion('boot', { storage: null, reload: () => void (reloads += 1) })).toBe(false);
    expect(reloads).toBe(0);
  });
});

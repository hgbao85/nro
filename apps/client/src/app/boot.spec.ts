// @vitest-environment jsdom
// Boot (ARCHITECTURE.md mục 6.2): status → so bản client → refresh một lần → đúng màn theo kết quả; URL đặt lại mật
// khẩu → màn Reset. Module được import một lần ở đầu file (không vi.resetModules): `runBoot` chỉ nhớ lần đang chạy.
import { type ApiErrorCode, PROTOCOL_VERSION } from '@dw/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_A, apiErrorResponse, createFakeFetch, fakeAccessToken, jsonResponse } from '../net/testing/fake-fetch';
import { screenStore } from '../state/screen-store';
import { sessionStore } from '../state/session-store';
import { statusStore } from '../state/status-store';
import { runBoot } from './boot';
import { clearVersionReloadFlag, reloadOnceForNewVersion } from './version-reload';

vi.mock('./version-reload', () => ({ reloadOnceForNewVersion: vi.fn(), clearVersionReloadFlag: vi.fn() }));

const STATUS = {
  maintenance: { active: false, message: null, startsAt: null, endsAt: null },
  announcements: [],
  serverTime: 0,
  protocolVersion: PROTOCOL_VERSION,
  minClientVersion: '0.1.0',
};

async function bootWith(
  refresh: () => Response | Promise<Response>,
  status: () => Response = () => jsonResponse(200, STATUS),
) {
  const fake = createFakeFetch((req) => (req.path === '/api/public/status' ? status() : refresh()));
  vi.stubGlobal('fetch', fake.fetchFn);
  const result = await runBoot();
  sessionStore.getState().clearSession(); // huỷ hẹn giờ refresh chủ động
  return { result, screen: screenStore.getState(), paths: fake.requests.map((r) => r.path) };
}

const refreshOk = () => jsonResponse(200, { accessToken: fakeAccessToken('a'), account: ACCOUNT_A });

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  screenStore.getState().showScreen('boot');
  statusStore.setState({ status: null, fetchedAt: null });
  sessionStore.getState().clearSession();
  vi.mocked(reloadOnceForNewVersion).mockReset().mockReturnValue(true);
  vi.mocked(clearVersionReloadFlag).mockReset();
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('runBoot', () => {
  it('refresh thành công → chọn nhân vật; gọi status trước refresh', async () => {
    const t = await bootWith(refreshOk);
    expect(t.result).toEqual({ kind: 'done' });
    expect(t.screen.screen).toBe('character-select');
    expect(t.paths).toEqual(['/api/public/status', '/api/auth/refresh']);
    expect(vi.mocked(clearVersionReloadFlag).mock.calls).toEqual([['boot']]); // bản đủ mới: xoá cờ do Boot đặt
  });

  it('gọi trùng khi đang chạy (StrictMode) → dùng chung một lần chạy, một lần refresh', async () => {
    const fake = createFakeFetch((req) =>
      req.path === '/api/public/status' ? jsonResponse(200, STATUS) : refreshOk(),
    );
    vi.stubGlobal('fetch', fake.fetchFn);
    const first = runBoot();
    expect(runBoot()).toBe(first);
    await first;
    sessionStore.getState().clearSession();
    expect(fake.requests.filter((r) => r.path === '/api/auth/refresh')).toHaveLength(1);
  });

  it.each([
    [401, 'REFRESH_INVALID', 'login', null],
    [403, 'ACCOUNT_BANNED', 'login', 'ACCOUNT_BANNED'],
    [503, 'MAINTENANCE', 'maintenance', null],
  ] as const)('refresh %i %s → màn %s', async (status, code, screen, notice) => {
    const t = await bootWith(() => apiErrorResponse(status, code));
    expect(t.result).toEqual({ kind: 'done' });
    expect(t.screen).toMatchObject({ screen, notice });
  });

  it.each([
    [503, 'SERVICE_UNAVAILABLE'],
    [429, 'RATE_LIMITED'],
    [500, 'INTERNAL'],
  ] as const satisfies readonly (readonly [number, ApiErrorCode])[])(
    'refresh %i %s → ở lại Boot với lỗi thử lại được',
    async (status, code) => {
      const t = await bootWith(() => apiErrorResponse(status, code));
      expect(t.result).toEqual({ kind: 'failed', code });
      expect(t.screen.screen).toBe('boot');
    },
  );

  it('bản client thấp hơn minClientVersion → tải lại trang (một lần), không refresh', async () => {
    const newer = () => jsonResponse(200, { ...STATUS, minClientVersion: '99.0.0' });
    const t = await bootWith(refreshOk, newer);
    expect(t.result).toEqual({ kind: 'outdated', reloading: true });
    expect(t.paths).toEqual(['/api/public/status']);
    expect(t.screen.screen).toBe('boot');
    expect(reloadOnceForNewVersion).toHaveBeenCalledWith('boot');
    vi.mocked(reloadOnceForNewVersion).mockReturnValue(false); // đã tải lại mà vẫn bản cũ
    expect((await bootWith(refreshOk, newer)).result).toEqual({ kind: 'outdated', reloading: false });
    expect(clearVersionReloadFlag).not.toHaveBeenCalled();
  });

  it('protocolVersion của server khác bundle (minClientVersion vẫn đạt) → cũng tải lại, không refresh', async () => {
    const other = () => jsonResponse(200, { ...STATUS, protocolVersion: PROTOCOL_VERSION + 1 });
    const t = await bootWith(refreshOk, other);
    expect(t.result).toEqual({ kind: 'outdated', reloading: true });
    expect(t.paths).toEqual(['/api/public/status']);
    expect(clearVersionReloadFlag).not.toHaveBeenCalled();
  });

  it('status lỗi → bỏ qua bước so bản, vẫn refresh', async () => {
    const t = await bootWith(refreshOk, () => apiErrorResponse(503, 'SERVICE_UNAVAILABLE'));
    expect(t.screen.screen).toBe('character-select');
    expect(reloadOnceForNewVersion).not.toHaveBeenCalled();
    expect(clearVersionReloadFlag).not.toHaveBeenCalled();
  });

  it('URL /reset-password?token=… → màn đặt lại mật khẩu, không refresh', async () => {
    window.history.replaceState(null, '', '/reset-password?token=abc');
    const t = await bootWith(() => apiErrorResponse(500, 'INTERNAL'));
    expect(t.screen).toMatchObject({ screen: 'reset-password', resetToken: 'abc' });
    expect(t.paths).not.toContain('/api/auth/refresh');
    expect(window.location.pathname + window.location.search).toBe('/'); // token bỏ khỏi URL ngay (PROTOCOL 11.5)
  });
});

// @vitest-environment jsdom
// P1-37: validate bằng schema dùng chung trước khi gửi, chống bấm 2 lần, lỗi tiếng Việt theo mã, thông báo
// bảo trì/sự kiện từ GET /api/public/status (HTML hiển thị dạng chữ, danh sách rỗng không vẽ khung rỗng, NT1-12).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import {
  ACCOUNT_A,
  apiErrorResponse,
  createFakeFetch,
  deferred,
  fakeAccessToken,
  jsonResponse,
  type FakeRoute,
} from '../../net/testing/fake-fetch';
import { screenStore } from '../../state/screen-store';
import { sessionStore } from '../../state/session-store';
import { statusStore } from '../../state/status-store';
import { LoginScreen } from './login-screen';

// Canvas không có trong jsdom: bộ sinh nền parallax ném lỗi → màn hiện nền trời CSS dự phòng (đúng nhánh thật).
vi.mock('../../game/assets/procedural', () => ({
  renderParallax: () => {
    throw new Error('jsdom không có canvas');
  },
  pixelImageToCanvas: () => {
    throw new Error('jsdom không có canvas');
  },
}));

const STATUS = {
  maintenance: { active: false, message: null, startsAt: null, endsAt: null },
  announcements: [
    { id: 'm1', kind: 'MAINTENANCE', title: 'Bảo trì định kỳ', body: 'Thứ Hai 02:00', startsAt: null, endsAt: null },
    { id: 'e1', kind: 'EVENT', title: 'Lễ hội', body: '<b>Chào</b> mừng', startsAt: null, endsAt: null },
  ],
  serverTime: 0,
  protocolVersion: 1,
  minClientVersion: '0.1.0',
};

const EMPTY_STATUS = {
  ...STATUS,
  maintenance: { active: false, message: null, startsAt: null, endsAt: null },
  announcements: [],
};

function mountWith(route: FakeRoute, status: object = STATUS) {
  const fake = createFakeFetch((req) => (req.path === '/api/public/status' ? jsonResponse(200, status) : route(req)));
  vi.stubGlobal('fetch', fake.fetchFn);
  render(<LoginScreen />);
  return { ...fake, logins: () => fake.requests.filter((r) => r.path === '/api/auth/login') };
}

beforeEach(() => {
  screenStore.getState().showScreen('login');
  statusStore.setState({ status: null, fetchedAt: null });
});

afterEach(() => {
  cleanup();
  sessionStore.getState().clearSession();
});

describe('LoginScreen', () => {
  it('đủ data-testid của D-18', () => {
    mountWith(() => apiErrorResponse(404, 'NOT_FOUND'));
    for (const id of ['login-username', 'login-password', 'login-remember', 'login-submit']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it('trống → lỗi theo trường, không gửi request', async () => {
    const user = userEvent.setup({ delay: null });
    const t = mountWith(() => apiErrorResponse(500, 'INTERNAL'));
    await user.click(screen.getByTestId('login-submit'));
    expect(screen.getByTestId('login-username-error').textContent).toBe(text.login.fields.login);
    expect(screen.getByTestId('login-password-error').textContent).toBe(text.login.fields.password);
    expect(t.logins()).toHaveLength(0);
  });

  it('bấm gửi 2 lần nhanh → 1 request; thành công → chọn nhân vật, phiên trong RAM', async () => {
    const user = userEvent.setup({ delay: null });
    const gate = deferred<Response>();
    const t = mountWith((req) => (req.path === '/api/auth/login' ? gate.promise : apiErrorResponse(404, 'NOT_FOUND')));
    await user.type(screen.getByTestId('login-username'), '  Player_A ');
    await user.type(screen.getByTestId('login-password'), 'mat-khau-1');
    await user.click(screen.getByTestId('login-remember'));
    await user.click(screen.getByTestId('login-submit'));
    await user.click(screen.getByTestId('login-submit'));
    expect(t.logins()).toHaveLength(1);
    expect(t.logins()[0]?.body).toEqual({ login: 'player_a', password: 'mat-khau-1', rememberMe: true });

    gate.resolve(jsonResponse(200, { accessToken: fakeAccessToken('a'), account: ACCOUNT_A }));
    await waitFor(() => expect(screenStore.getState().screen).toBe('character-select'));
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0); // A-48
  });

  it.each([
    ['INVALID_CREDENTIALS', 401],
    ['TOO_MANY_ATTEMPTS', 429],
    ['MAINTENANCE', 503],
    ['SERVICE_UNAVAILABLE', 503],
  ] as const)('%s → thông báo tiếng Việt, ở lại màn đăng nhập', async (code, status) => {
    const user = userEvent.setup({ delay: null });
    mountWith(() => apiErrorResponse(status, code));
    await user.type(screen.getByTestId('login-username'), 'player_a');
    await user.type(screen.getByTestId('login-password'), 'sai-mat-khau');
    await user.click(screen.getByTestId('login-submit'));
    expect((await screen.findByTestId('login-error')).textContent).toBe(text.errors[code]);
    expect(screenStore.getState().screen).toBe('login');
  });

  it('hiện thông báo bảo trì và sự kiện; HTML trong body hiển thị dạng chữ', async () => {
    mountWith(() => apiErrorResponse(404, 'NOT_FOUND'));
    const maintenance = await screen.findByTestId('system-notice');
    expect(maintenance.textContent).toContain('Bảo trì định kỳ');
    const events = screen.getByTestId('login-events');
    expect(events.textContent).toContain('<b>Chào</b> mừng');
    expect(events.querySelector('b')).toBeNull();
  });

  it('danh sách thông báo rỗng, không bảo trì → không vẽ khung rỗng, cột thông báo trống (ẩn bằng :empty), form nguyên vẹn', async () => {
    mountWith(() => apiErrorResponse(404, 'NOT_FOUND'), EMPTY_STATUS);
    await waitFor(() => expect(statusStore.getState().status).not.toBeNull());
    expect(screen.queryByTestId('system-notice')).toBeNull();
    expect(screen.queryByTestId('login-events')).toBeNull();
    expect(screen.queryAllByTestId('login-announcement')).toHaveLength(0);
    const aside = screen.getByTestId('login-screen').querySelector('aside.dw-auth-aside');
    expect(aside?.childNodes.length).toBe(0);
    for (const id of ['login-username', 'login-password', 'login-remember', 'login-submit', 'login-to-register']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it('bảo trì đang bật, message null, không có thông báo → chỉ tiêu đề bảo trì, không danh sách rỗng', async () => {
    mountWith(() => apiErrorResponse(404, 'NOT_FOUND'), {
      ...EMPTY_STATUS,
      maintenance: { ...EMPTY_STATUS.maintenance, active: true },
    });
    const notice = await screen.findByTestId('system-notice');
    expect(notice.textContent).toBe(text.announcements.maintenanceActive);
    expect(notice.querySelector('ul')).toBeNull();
    expect(screen.queryByTestId('login-events')).toBeNull();
    expect(screen.getByTestId('login-submit')).toBeTruthy();
  });

  it('thông báo đổi tài khoản ở tab khác (D-27)', () => {
    screenStore.getState().showScreen('login', { notice: 'ACCOUNT_CHANGED' });
    mountWith(() => apiErrorResponse(404, 'NOT_FOUND'));
    expect(screen.getByTestId('login-notice').textContent).toBe('Phiên đăng nhập đã thay đổi ở tab khác');
  });
});

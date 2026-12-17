// @vitest-environment jsdom
// Màn bảo trì (PROTOCOL.md mục 2.3): hết bảo trì thì refresh rồi về Chọn nhân vật. Refresh không có hạn phía client
// (A-355, QA-P1-14) nên có thể trả lời rất muộn: người chơi đã rời màn (bấm "Về đăng nhập") thì kết quả muộn không kéo
// họ về Chọn nhân vật.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCOUNT_A,
  apiErrorResponse,
  createFakeFetch,
  deferred,
  fakeAccessToken,
  jsonResponse,
} from '../../net/testing/fake-fetch';
import { screenStore } from '../../state/screen-store';
import { sessionStore } from '../../state/session-store';
import { statusStore } from '../../state/status-store';
import { MaintenanceScreen } from './maintenance-screen';

// Canvas không có trong jsdom: bộ sinh nền parallax ném lỗi → màn hiện nền trời CSS dự phòng (đúng nhánh thật).
vi.mock('../../game/assets/procedural', () => ({
  renderParallax: () => {
    throw new Error('jsdom không có canvas');
  },
  pixelImageToCanvas: () => {
    throw new Error('jsdom không có canvas');
  },
}));

const STATUS_ENDED = {
  maintenance: { active: false, message: null, startsAt: null, endsAt: null },
  announcements: [],
  serverTime: 0,
  protocolVersion: 1,
  minClientVersion: '0.1.0',
};

function mountWithSlowRefresh() {
  const late = deferred<Response>();
  const fake = createFakeFetch((req) => {
    if (req.path === '/api/public/status') return jsonResponse(200, STATUS_ENDED);
    if (req.path === '/api/auth/refresh') return late.promise;
    return apiErrorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake.fetchFn);
  render(<MaintenanceScreen />);
  const refreshes = () => fake.requests.filter((r) => r.path === '/api/auth/refresh').length;
  return { late, refreshes };
}

const refreshed = () => jsonResponse(200, { accessToken: fakeAccessToken('a'), account: ACCOUNT_A });

beforeEach(() => {
  screenStore.getState().showScreen('maintenance');
  statusStore.setState({ status: null, fetchedAt: null });
});

afterEach(() => {
  cleanup();
  sessionStore.getState().clearSession(); // huỷ hẹn giờ refresh chủ động
  vi.unstubAllGlobals();
});

describe('MaintenanceScreen', () => {
  it('hết bảo trì: refresh xong → Chọn nhân vật', async () => {
    const t = mountWithSlowRefresh();
    await waitFor(() => expect(t.refreshes()).toBe(1));
    t.late.resolve(refreshed());
    await waitFor(() => expect(screenStore.getState().screen).toBe('character-select'));
  });

  it('refresh trả lời sau khi người chơi đã bấm "Về đăng nhập": ở lại màn đang đứng', async () => {
    const user = userEvent.setup({ delay: null });
    const t = mountWithSlowRefresh();
    await waitFor(() => expect(t.refreshes()).toBe(1));
    await user.click(screen.getByTestId('maintenance-to-login'));
    expect(screenStore.getState().screen).toBe('login');

    t.late.resolve(refreshed());
    await waitFor(() => expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screenStore.getState().screen).toBe('login');
  });
});

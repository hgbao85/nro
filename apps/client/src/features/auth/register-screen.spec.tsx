// @vitest-environment jsdom
// P1-37: modal điều khoản từ GET /api/public/terms, gửi acceptTerms + termsVersion, lỗi theo trường.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import {
  ACCOUNT_A,
  apiErrorResponse,
  createFakeFetch,
  fakeAccessToken,
  jsonResponse,
  type FakeRoute,
} from '../../net/testing/fake-fetch';
import { screenStore } from '../../state/screen-store';
import { sessionStore } from '../../state/session-store';
import { RegisterScreen } from './register-screen';

// Canvas không có trong jsdom: bộ sinh nền parallax ném lỗi → màn hiện nền trời CSS dự phòng (đúng nhánh thật).
vi.mock('../../game/assets/procedural', () => ({
  renderParallax: () => {
    throw new Error('jsdom không có canvas');
  },
  pixelImageToCanvas: () => {
    throw new Error('jsdom không có canvas');
  },
}));

const TERMS = { version: '1.0', contentMarkdown: '# Điều khoản\n\nKhông <script>x</script> HTML.' };

function mountWith(register: FakeRoute) {
  const fake = createFakeFetch((req) => {
    if (req.path === '/api/public/terms') return jsonResponse(200, TERMS);
    if (req.path === '/api/auth/register') return register(req);
    return apiErrorResponse(404, 'NOT_FOUND');
  });
  vi.stubGlobal('fetch', fake.fetchFn);
  render(<RegisterScreen />);
  return { ...fake, count: (path: string) => fake.requests.filter((r) => r.path === path).length };
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, username = 'player_a') {
  await user.type(screen.getByTestId('register-username'), username);
  await user.type(screen.getByTestId('register-email'), 'a@example.test');
  await user.type(screen.getByTestId('register-password'), 'mat-khau-dai');
}

beforeEach(() => screenStore.getState().showScreen('register'));
afterEach(() => {
  cleanup();
  sessionStore.getState().clearSession();
});

describe('RegisterScreen', () => {
  it('modal điều khoản: nội dung từ API, markdown không cho HTML thô, "Tôi đồng ý" tick ô', async () => {
    const user = userEvent.setup({ delay: null });
    mountWith(() => apiErrorResponse(500, 'INTERNAL'));
    await user.click(await screen.findByTestId('register-view-terms'));
    const modal = screen.getByTestId('terms-modal');
    expect(modal.textContent).toContain('Không <script>x</script> HTML.');
    expect(modal.querySelector('script')).toBeNull();
    await user.click(screen.getByTestId('terms-accept'));
    expect(screen.queryByTestId('terms-modal')).toBeNull();
    expect((screen.getByTestId('register-terms') as HTMLInputElement).checked).toBe(true);
  });

  it('tên đăng nhập có chữ hoa hoặc chưa đồng ý điều khoản → lỗi theo trường, không gửi', async () => {
    const user = userEvent.setup({ delay: null });
    const t = mountWith(() => apiErrorResponse(500, 'INTERNAL'));
    await screen.findByTestId('register-view-terms');
    await fillForm(user, 'Player_A');
    await user.click(screen.getByTestId('register-submit'));
    expect(screen.getByTestId('register-username-error').textContent).toBe(text.register.fields.username);
    expect(screen.getByTestId('register-terms-error').textContent).toBe(text.register.fields.acceptTerms);
    expect(t.count('/api/auth/register')).toBe(0);
  });

  it('hợp lệ → gửi acceptTerms: true + termsVersion hiện hành, đăng nhập luôn', async () => {
    const user = userEvent.setup({ delay: null });
    const t = mountWith(() => jsonResponse(201, { accessToken: fakeAccessToken('a'), account: ACCOUNT_A }));
    await screen.findByTestId('register-view-terms');
    await fillForm(user);
    await user.click(screen.getByTestId('register-terms'));
    await user.click(screen.getByTestId('register-submit'));
    await waitFor(() => expect(screenStore.getState().screen).toBe('character-select'));
    expect(t.requests.find((r) => r.path === '/api/auth/register')?.body).toEqual({
      username: 'player_a',
      email: 'a@example.test',
      password: 'mat-khau-dai',
      acceptTerms: true,
      termsVersion: '1.0',
    });
    expect(sessionStore.getState().tabAccountId).toBe(ACCOUNT_A.id);
  });

  it('EMAIL_TAKEN → lỗi ở ô email', async () => {
    const user = userEvent.setup({ delay: null });
    mountWith(() => apiErrorResponse(409, 'EMAIL_TAKEN'));
    await screen.findByTestId('register-view-terms');
    await fillForm(user);
    await user.click(screen.getByTestId('register-terms'));
    await user.click(screen.getByTestId('register-submit'));
    expect((await screen.findByTestId('register-email-error')).textContent).toBe(text.errors.EMAIL_TAKEN);
  });

  it('TERMS_OUTDATED → tải lại điều khoản, bỏ tick, yêu cầu đồng ý lại', async () => {
    const user = userEvent.setup({ delay: null });
    const t = mountWith(() => apiErrorResponse(409, 'TERMS_OUTDATED'));
    await screen.findByTestId('register-view-terms');
    await fillForm(user);
    await user.click(screen.getByTestId('register-terms'));
    await user.click(screen.getByTestId('register-submit'));
    expect((await screen.findByTestId('register-error')).textContent).toBe(text.errors.TERMS_OUTDATED);
    expect(t.count('/api/public/terms')).toBe(2);
    expect((screen.getByTestId('register-terms') as HTMLInputElement).checked).toBe(false);
  });
});

// Màn Đặt lại mật khẩu, mở từ liên kết trong mail `/reset-password?token=…` (PROTOCOL.md mục 10.5, NT1-11).
// Thành công → server thu hồi mọi phiên (D-13) → xoá phiên trong RAM, bỏ token khỏi URL, về Đăng nhập kèm thông báo.
import { RESET_TOKEN_REGEX, ResetPasswordRequestSchema } from '@dw/shared';
import { useState, type FormEvent } from 'react';
import { vi } from '../../i18n/vi';
import { api, authClient } from '../../net/clients';
import { ApiRequestError } from '../../net/http';
import { useScreenStore } from '../../state/hooks';
import { resetClientState } from '../../state/reset-client-state';
import { showScreen } from '../../state/screen-store';
import { Button } from '../../ui/button';
import { describeError } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Panel } from '../../ui/panel';
import { PasswordField } from '../../ui/password-field';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { AuthLayout } from './auth-layout';
import { clearResetUrl } from './reset-url';

export function ResetPasswordScreen() {
  const token = useScreenStore((s) => s.resetToken) ?? '';
  const [newPassword, setNewPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(() => !RESET_TOKEN_REGEX.test(token));
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useSubmitGuard();

  const leave = (screen: 'login' | 'forgot-password') => {
    clearResetUrl();
    showScreen(screen);
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setError(null);
      const parsed = ResetPasswordRequestSchema.safeParse({ token, newPassword });
      if (!parsed.success) {
        const tokenIssue = parsed.error.issues.some((issue) => issue.path[0] === 'token');
        setTokenInvalid(tokenIssue);
        setFieldError(tokenIssue ? null : vi.reset.fields.newPassword);
        return;
      }
      setFieldError(null);
      try {
        await api.resetPassword(parsed.data);
        authClient.clearAccessToken(); // mọi phiên cũ đã bị thu hồi ở server
        resetClientState();
        clearResetUrl();
        showScreen('login', { notice: 'PASSWORD_RESET_DONE' });
      } catch (err) {
        if (err instanceof ApiRequestError && err.code === 'RESET_TOKEN_INVALID') setTokenInvalid(true);
        else if (err instanceof ApiRequestError && err.code === 'VALIDATION_FAILED') {
          setFieldError(vi.reset.fields.newPassword);
        } else setError(describeError(err));
      }
    });
  };

  return (
    <AuthLayout testId="reset-screen">
      <Panel title={vi.reset.title}>
        {tokenInvalid ? (
          <>
            <FormMessage kind="error" testId="reset-token-invalid">
              {vi.errors.RESET_TOKEN_INVALID}
            </FormMessage>
            <Button testId="reset-request-new" onClick={() => leave('forgot-password')}>
              {vi.reset.requestNew}
            </Button>
          </>
        ) : (
          <form className="dw-form" noValidate onSubmit={onSubmit}>
            <PasswordField
              label={vi.reset.newPassword}
              hint={vi.reset.passwordHint}
              testId="reset-password"
              name="new-password"
              autoComplete="new-password"
              value={newPassword}
              error={fieldError}
              onChange={(e) => setNewPassword(e.currentTarget.value)}
            />
            {error !== null && (
              <FormMessage kind="error" testId="reset-error">
                {error}
              </FormMessage>
            )}
            <Button type="submit" testId="reset-submit" disabled={pending} aria-busy={pending}>
              {pending ? vi.common.processing : vi.reset.submit}
            </Button>
          </form>
        )}
        <Button variant="link" testId="reset-to-login" onClick={() => leave('login')}>
          {vi.reset.toLogin}
        </Button>
      </Panel>
    </AuthLayout>
  );
}

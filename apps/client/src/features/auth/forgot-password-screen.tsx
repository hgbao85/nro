// Màn Quên mật khẩu (MASTER_SPEC.md Phần 3): nhập email → POST /api/auth/forgot-password, luôn 200 dù email có tồn
// tại hay không (không lộ tài khoản) → về Đăng nhập kèm thông báo đã gửi.
import { ForgotPasswordRequestSchema } from '@dw/shared';
import { useState, type FormEvent } from 'react';
import { vi } from '../../i18n/vi';
import { api } from '../../net/clients';
import { showScreen } from '../../state/screen-store';
import { Button } from '../../ui/button';
import { describeError } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Panel } from '../../ui/panel';
import { TextField } from '../../ui/text-field';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { AuthLayout } from './auth-layout';

export function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useSubmitGuard();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setError(null);
      const parsed = ForgotPasswordRequestSchema.safeParse({ email });
      if (!parsed.success) {
        setFieldError(vi.forgot.fields.email);
        return;
      }
      setFieldError(null);
      try {
        await api.forgotPassword(parsed.data);
        showScreen('login', { notice: 'RESET_EMAIL_SENT' });
      } catch (err) {
        setError(describeError(err));
      }
    });
  };

  return (
    <AuthLayout testId="forgot-screen">
      <Panel title={vi.forgot.title}>
        <p className="dw-field-hint">{vi.forgot.intro}</p>
        <form className="dw-form" noValidate onSubmit={onSubmit}>
          <TextField
            label={vi.forgot.email}
            testId="forgot-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            error={fieldError}
            onChange={(e) => setEmail(e.currentTarget.value)}
          />
          {error !== null && (
            <FormMessage kind="error" testId="forgot-error">
              {error}
            </FormMessage>
          )}
          <Button type="submit" testId="forgot-submit" disabled={pending} aria-busy={pending}>
            {pending ? vi.common.processing : vi.forgot.submit}
          </Button>
        </form>
        <Button variant="link" testId="forgot-to-login" onClick={() => showScreen('login')}>
          {vi.common.back}
        </Button>
      </Panel>
    </AuthLayout>
  );
}

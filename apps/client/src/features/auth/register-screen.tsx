// Màn Đăng ký (MASTER_SPEC.md Phần 3, PROTOCOL.md mục 10.5): username 4–20 [a-z0-9_] (chữ hoa bị từ chối, không tự
// đổi), email, mật khẩu 8–128, bắt buộc đồng ý điều khoản (modal từ GET /api/public/terms). Gửi `acceptTerms: true`
// và `termsVersion` của bản điều khoản đang hiển thị; đăng ký xong là đăng nhập luôn → chọn nhân vật.
import { RegisterRequestSchema } from '@dw/shared';
import { useState, type FormEvent } from 'react';
import { vi } from '../../i18n/vi';
import { api } from '../../net/clients';
import { ApiRequestError } from '../../net/http';
import { showScreen } from '../../state/screen-store';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { describeError } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Panel } from '../../ui/panel';
import { PasswordField } from '../../ui/password-field';
import { TextField } from '../../ui/text-field';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { AuthLayout } from './auth-layout';
import { issuePaths, mapFieldErrors, serverFieldPaths, type FormFieldErrors } from './form-errors';
import { TermsModal } from './terms-modal';
import { useTerms } from './use-terms';

type RegisterField = keyof typeof vi.register.fields;

/** Mã lỗi gắn vào một trường cụ thể thay vì báo chung. */
const CODE_FIELD: Partial<Record<string, RegisterField>> = {
  USERNAME_TAKEN: 'username',
  EMAIL_TAKEN: 'email',
  TERMS_NOT_ACCEPTED: 'acceptTerms',
};

export function RegisterScreen() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [fields, setFields] = useState<FormFieldErrors<RegisterField>>({});
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useSubmitGuard();
  const terms = useTerms();
  const termsVersion = terms.state.kind === 'ready' ? terms.state.terms.version : '';

  const onServerError = async (err: unknown) => {
    if (!(err instanceof ApiRequestError)) return setError(describeError(err));
    if (err.code === 'TERMS_OUTDATED') {
      setAcceptTerms(false); // bản mới: phải đọc và đồng ý lại
      await terms.reload();
      return setError(describeError(err));
    }
    const field = CODE_FIELD[err.code];
    if (field !== undefined) return setFields({ [field]: describeError(err) ?? vi.register.fields[field] });
    if (err.code === 'VALIDATION_FAILED') {
      const mapped = mapFieldErrors(serverFieldPaths(err.fields), vi.register.fields);
      setFields(mapped.fields);
      if (!mapped.hasOther && Object.keys(mapped.fields).length > 0) return;
    }
    setError(describeError(err));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setError(null);
      const parsed = RegisterRequestSchema.safeParse({ username, email, password, acceptTerms, termsVersion });
      if (!parsed.success) {
        setFields(mapFieldErrors(issuePaths(parsed.error.issues), vi.register.fields).fields);
        return;
      }
      setFields({});
      try {
        await api.register(parsed.data);
        showScreen('character-select');
      } catch (err) {
        await onServerError(err);
      }
    });
  };

  return (
    <AuthLayout testId="register-screen">
      <Panel title={vi.register.title}>
        <form className="dw-form" noValidate onSubmit={onSubmit}>
          <TextField
            label={vi.register.username}
            hint={vi.register.usernameHint}
            testId="register-username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            error={fields.username}
            onChange={(e) => setUsername(e.currentTarget.value)}
          />
          <TextField
            label={vi.register.email}
            testId="register-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            error={fields.email}
            onChange={(e) => setEmail(e.currentTarget.value)}
          />
          <PasswordField
            label={vi.register.password}
            hint={vi.register.passwordHint}
            testId="register-password"
            name="new-password"
            autoComplete="new-password"
            value={password}
            error={fields.password}
            onChange={(e) => setPassword(e.currentTarget.value)}
          />
          <Checkbox
            label={vi.register.acceptTerms}
            testId="register-terms"
            checked={acceptTerms}
            onChange={setAcceptTerms}
            error={fields.acceptTerms ?? fields.termsVersion}
          />
          {terms.state.kind === 'ready' && (
            <Button variant="link" testId="register-view-terms" onClick={() => setTermsOpen(true)}>
              {vi.register.viewTerms}
            </Button>
          )}
          {terms.state.kind === 'loading' && <p className="dw-field-hint">{vi.register.termsLoading}</p>}
          {terms.state.kind === 'failed' && (
            <div className="dw-inline-retry">
              <FormMessage kind="error" testId="register-terms-failed">
                {vi.register.termsFailed}
              </FormMessage>
              <Button variant="secondary" testId="register-terms-retry" onClick={() => void terms.reload()}>
                {vi.common.retry}
              </Button>
            </div>
          )}
          {error !== null && (
            <FormMessage kind="error" testId="register-error">
              {error}
            </FormMessage>
          )}
          <Button type="submit" testId="register-submit" disabled={pending} aria-busy={pending}>
            {pending ? vi.common.processing : vi.register.submit}
          </Button>
        </form>
        <Button variant="link" testId="register-to-login" onClick={() => showScreen('login')}>
          {vi.register.toLogin}
        </Button>
      </Panel>
      {termsOpen && terms.state.kind === 'ready' && (
        <TermsModal
          terms={terms.state.terms}
          onClose={() => setTermsOpen(false)}
          onAccept={() => {
            setAcceptTerms(true);
            setTermsOpen(false);
          }}
        />
      )}
    </AuthLayout>
  );
}

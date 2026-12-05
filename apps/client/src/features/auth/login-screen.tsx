// Màn Đăng nhập (MASTER_SPEC.md Phần 3, P1-37): ô login (username hoặc email), mật khẩu, "Ghi nhớ đăng nhập",
// khung thông báo bảo trì/sự kiện. Validate bằng LoginRequestSchema dùng chung trước khi gửi.
import { LoginRequestSchema } from '@dw/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { vi } from '../../i18n/vi';
import { api } from '../../net/clients';
import { ApiRequestError } from '../../net/http';
import { useScreenStore } from '../../state/hooks';
import { showScreen, type ScreenNotice } from '../../state/screen-store';
import { Button } from '../../ui/button';
import { Checkbox } from '../../ui/checkbox';
import { describeError } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Panel } from '../../ui/panel';
import { PasswordField } from '../../ui/password-field';
import { TextField } from '../../ui/text-field';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { AnnouncementsPanel } from './announcements-panel';
import { AuthLayout } from './auth-layout';
import { issuePaths, mapFieldErrors, serverFieldPaths, type FormFieldErrors } from './form-errors';
import { loadPublicStatus } from './public-status';

type LoginField = keyof typeof vi.login.fields;

const STATUS_MAX_AGE_MS = 30_000;
// Record theo đủ mọi `ScreenNotice` (thêm mã mới thì TypeScript bắt buộc khai ở đây). Các mã từ màn Game (A-222)
// thường hiện ở Chọn nhân vật, nhưng vẫn có kiểu hiển thị nếu tới màn này.
const NOTICE_KIND: Readonly<Record<ScreenNotice, 'error' | 'info' | 'success'>> = {
  ACCOUNT_BANNED: 'error',
  ACCOUNT_CHANGED: 'info',
  SESSION_EXPIRED: 'info',
  PASSWORD_RESET_DONE: 'success',
  RESET_EMAIL_SENT: 'success',
  LOGGED_OUT: 'info',
  GAME_SERVER_FULL: 'info',
  GAME_CHARACTER_MISSING: 'error',
  KICKED_ELSEWHERE: 'error',
  KICKED_VIOLATION: 'error',
  KICKED_IDLE: 'info',
  KICKED_CHARACTER_DELETED: 'error',
};

export function LoginScreen() {
  const notice = useScreenStore((s) => s.notice);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [fields, setFields] = useState<FormFieldErrors<LoginField>>({});
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useSubmitGuard();

  useEffect(() => {
    void loadPublicStatus(STATUS_MAX_AGE_MS);
  }, []);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setError(null);
      const parsed = LoginRequestSchema.safeParse({ login, password, rememberMe });
      if (!parsed.success) {
        setFields(mapFieldErrors(issuePaths(parsed.error.issues), vi.login.fields).fields);
        return;
      }
      setFields({});
      try {
        await api.login(parsed.data);
        showScreen('character-select');
      } catch (err) {
        if (err instanceof ApiRequestError && err.code === 'VALIDATION_FAILED') {
          const mapped = mapFieldErrors(serverFieldPaths(err.fields), vi.login.fields);
          setFields(mapped.fields);
          if (!mapped.hasOther && Object.keys(mapped.fields).length > 0) return;
        }
        setError(describeError(err));
      }
    });
  };

  return (
    <AuthLayout testId="login-screen" aside={<AnnouncementsPanel />}>
      <Panel title={vi.login.title}>
        {notice !== null && (
          <FormMessage kind={NOTICE_KIND[notice]} testId="login-notice">
            {vi.notice[notice]}
          </FormMessage>
        )}
        <form className="dw-form" noValidate onSubmit={onSubmit}>
          <TextField
            label={vi.login.login}
            testId="login-username"
            name="login"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={login}
            error={fields.login}
            onChange={(e) => setLogin(e.currentTarget.value)}
          />
          <PasswordField
            label={vi.login.password}
            testId="login-password"
            name="password"
            autoComplete="current-password"
            value={password}
            error={fields.password}
            onChange={(e) => setPassword(e.currentTarget.value)}
          />
          {error !== null && (
            <FormMessage kind="error" testId="login-error">
              {error}
            </FormMessage>
          )}
          <div className="dw-form-submit-row">
            <Checkbox label={vi.login.remember} testId="login-remember" checked={rememberMe} onChange={setRememberMe} />
            <Button type="submit" testId="login-submit" disabled={pending} aria-busy={pending}>
              {pending ? vi.common.processing : vi.login.submit}
            </Button>
          </div>
        </form>
        <div className="dw-btn-row">
          <Button variant="secondary" testId="login-to-register" onClick={() => showScreen('register')}>
            {vi.login.toRegister}
          </Button>
          <Button variant="link" testId="login-to-forgot" onClick={() => showScreen('forgot-password')}>
            {vi.login.toForgot}
          </Button>
        </div>
      </Panel>
    </AuthLayout>
  );
}

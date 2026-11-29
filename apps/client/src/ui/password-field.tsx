// Ô mật khẩu có nút ẩn/hiện (QA TC-P1-AUTH-19). `autoComplete` do màn gọi đặt: current-password / new-password.
import { useState } from 'react';
import { vi } from '../i18n/vi';
import { TextField, type TextFieldProps } from './text-field';

export type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing'>;

export function PasswordField({ testId, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      testId={testId}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          className="dw-field-toggle"
          data-testid={`${testId}-toggle`}
          aria-pressed={visible}
          aria-label={visible ? vi.common.hidePassword : vi.common.showPassword}
          title={visible ? vi.common.hidePassword : vi.common.showPassword}
          onClick={() => setVisible((v) => !v)}
        >
          <EyeIcon crossed={visible} />
        </button>
      }
    />
  );
}

/** Icon SVG viết tay trên lưới 24×24, nét 2 px (ASSETS.md mục 4.11). */
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
      {crossed && <path d="M4 20L20 4" stroke="currentColor" strokeWidth="2" />}
    </svg>
  );
}

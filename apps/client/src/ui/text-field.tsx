// Ô nhập có nhãn, gợi ý và lỗi theo trường (ASSETS.md mục 4.11: font-size ≥ 16 px để iOS không tự phóng to).
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  testId: string;
  hint?: string;
  error?: string | null | undefined;
  /** Phần tử đặt bên phải ô nhập (ví dụ nút ẩn/hiện mật khẩu). */
  trailing?: ReactNode;
}

export function TextField({ label, testId, hint, error, trailing, className, ...input }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hasError = error !== undefined && error !== null && error.length > 0;
  const describedBy = [hint !== undefined ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className={`dw-field${className !== undefined ? ` ${className}` : ''}`}>
      <label htmlFor={id} className="dw-field-label">
        {label}
      </label>
      <div className="dw-field-row">
        <input
          id={id}
          data-testid={testId}
          className="dw-input"
          aria-invalid={hasError ? true : undefined}
          aria-describedby={describedBy.length > 0 ? describedBy : undefined}
          {...input}
        />
        {trailing}
      </div>
      {hint !== undefined && (
        <p id={hintId} className="dw-field-hint">
          {hint}
        </p>
      )}
      {hasError && (
        <p id={errorId} className="dw-field-error" data-testid={`${testId}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

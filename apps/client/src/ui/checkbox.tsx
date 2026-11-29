// Ô đánh dấu có nhãn, vùng bấm ≥ 48 px (ASSETS.md mục 4.11).
import { useId, type ReactNode } from 'react';

export interface CheckboxProps {
  label: ReactNode;
  testId: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null | undefined;
  disabled?: boolean;
}

export function Checkbox({ label, testId, checked, onChange, error, disabled = false }: CheckboxProps) {
  const id = useId();
  const hasError = error !== undefined && error !== null && error.length > 0;
  return (
    <div className="dw-check">
      <label htmlFor={id} className="dw-check-label">
        <input
          id={id}
          type="checkbox"
          data-testid={testId}
          className="dw-check-input"
          checked={checked}
          disabled={disabled}
          aria-invalid={hasError ? true : undefined}
          aria-describedby={hasError ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.currentTarget.checked)}
        />
        <span>{label}</span>
      </label>
      {hasError && (
        <p id={`${id}-error`} className="dw-field-error" data-testid={`${testId}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

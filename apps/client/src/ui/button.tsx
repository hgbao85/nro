// Nút dùng chung (ASSETS.md mục 4.11: cao tối thiểu 48 px cho cảm ứng). Chỉ dùng cho hành động có logic thật (D-07).
import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'link';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  testId?: string;
}

export function Button({ variant = 'primary', testId, className, type = 'button', ...rest }: ButtonProps) {
  const classes = `dw-btn dw-btn-${variant}${className !== undefined ? ` ${className}` : ''}`;
  return <button type={type} data-testid={testId} className={classes} {...rest} />;
}

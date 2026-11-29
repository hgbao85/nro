// Dòng thông báo của form: lỗi (role="alert") hoặc thông tin (role="status").
import type { ReactNode } from 'react';

export interface FormMessageProps {
  kind: 'error' | 'info' | 'success';
  testId: string;
  children: ReactNode;
}

export function FormMessage({ kind, testId, children }: FormMessageProps) {
  return (
    <p className={`dw-msg dw-msg-${kind}`} role={kind === 'error' ? 'alert' : 'status'} data-testid={testId}>
      {children}
    </p>
  );
}

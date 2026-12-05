// Dòng thông báo của form: lỗi hoặc cảnh báo (role="alert"), thông tin hoặc thành công (role="status").
import type { ReactNode } from 'react';

export interface FormMessageProps {
  kind: 'error' | 'warning' | 'info' | 'success';
  testId: string;
  children: ReactNode;
}

export function FormMessage({ kind, testId, children }: FormMessageProps) {
  return (
    <p
      className={`dw-msg dw-msg-${kind}`}
      role={kind === 'error' || kind === 'warning' ? 'alert' : 'status'}
      data-testid={testId}
    >
      {children}
    </p>
  );
}

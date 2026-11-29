// Khung cửa sổ kiểu pixel cổ điển (MASTER_SPEC.md Phần 3, ASSETS.md mục 4.11): viền 2 px, nền tối trong mờ.
import { useId, type ReactNode } from 'react';

export interface PanelProps {
  title: string;
  testId?: string;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, testId, className, children }: PanelProps) {
  const headingId = useId();
  return (
    <section
      className={`dw-panel${className !== undefined ? ` ${className}` : ''}`}
      aria-labelledby={headingId}
      data-testid={testId}
    >
      <h2 id={headingId} className="dw-panel-title">
        {title}
      </h2>
      {children}
    </section>
  );
}

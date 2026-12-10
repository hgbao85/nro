// Hộp thoại phủ màn hình: Esc hoặc bấm nền để đóng, focus vào hộp thoại khi mở và trả focus khi đóng.
// `layerClassName` thêm lớp cho nền phủ (vd. đổi tầng z-index của hộp thoại chặn); `dataAttributes` gắn thêm `data-*`
// vào chính phần tử mang `data-testid` để E2E đọc trạng thái (vd. `data-reason` của `kicked-dialog`).
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { vi } from '../i18n/vi';

export type ModalDataAttributes = Readonly<Record<`data-${string}`, string>>;

export interface ModalProps {
  title: string;
  testId: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  layerClassName?: string;
  dataAttributes?: ModalDataAttributes;
}

export function Modal({ title, testId, onClose, children, footer, layerClassName, dataAttributes }: ModalProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, []);

  return (
    <div
      className={`dw-modal-backdrop${layerClassName !== undefined ? ` ${layerClassName}` : ''}`}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        {...dataAttributes}
        ref={dialogRef}
        className="dw-modal dw-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        data-testid={testId}
      >
        <div className="dw-modal-head">
          <h2 id={headingId} className="dw-panel-title">
            {title}
          </h2>
          <button
            type="button"
            className="dw-modal-x"
            aria-label={vi.common.close}
            title={vi.common.close}
            data-testid={`${testId}-close`}
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        </div>
        <div className="dw-modal-body">{children}</div>
        {footer !== undefined && <div className="dw-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

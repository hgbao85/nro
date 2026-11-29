// Modal điều khoản sử dụng: nội dung từ GET /api/public/terms, Markdown không cho HTML thô (PROTOCOL.md mục 10.5).
import type { TermsResponse } from '@dw/shared';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { Button } from '../../ui/button';
import { MarkdownText } from '../../ui/markdown-text';
import { Modal } from '../../ui/modal';

export interface TermsModalProps {
  terms: TermsResponse;
  onClose: () => void;
  onAccept: () => void;
}

export function TermsModal({ terms, onClose, onAccept }: TermsModalProps) {
  return (
    <Modal
      title={vi.terms.title}
      testId="terms-modal"
      onClose={onClose}
      footer={
        <Button testId="terms-accept" onClick={onAccept}>
          {vi.terms.accept}
        </Button>
      }
    >
      <p className="dw-field-hint" data-testid="terms-version">
        {format(vi.terms.version, { version: terms.version })}
      </p>
      <MarkdownText source={terms.contentMarkdown} testId="terms-content" />
    </Modal>
  );
}

// Xoá nhân vật phải gõ lại đúng tên (D-15, PROTOCOL.md mục 10.5): so khớp sau NFC + trim, phân biệt hoa thường —
// giống cách server so; server vẫn là bên quyết định (CONFIRM_NAME_MISMATCH).
import type { CharacterSummary } from '@dw/shared';
import { DeleteCharacterRequestSchema } from '@dw/shared';
import { useState, type FormEvent } from 'react';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { Button } from '../../ui/button';
import { describeError, errorCodeOf } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Modal } from '../../ui/modal';
import { TextField } from '../../ui/text-field';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { deleteCharacter, loadCharacters } from './character-actions';

export const matchesCharacterName = (typed: string, actual: string): boolean =>
  typed.normalize('NFC').trim() === actual;

export interface DeleteCharacterDialogProps {
  character: CharacterSummary;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteCharacterDialog({ character, onClose, onDeleted }: DeleteCharacterDialogProps) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useSubmitGuard();
  const matches = matchesCharacterName(typed, character.name);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!matches) return;
    void run(async () => {
      setError(null);
      const parsed = DeleteCharacterRequestSchema.safeParse({ confirmName: typed });
      if (!parsed.success) {
        setError(vi.errors.CONFIRM_NAME_MISMATCH);
        return;
      }
      try {
        await deleteCharacter(character.id, parsed.data.confirmName);
        onDeleted();
      } catch (err) {
        if (errorCodeOf(err) === 'CHARACTER_NOT_FOUND') void loadCharacters().catch(() => undefined);
        setError(describeError(err));
      }
    });
  };

  return (
    <Modal title={vi.character.deleteTitle} testId="char-delete-dialog" onClose={onClose}>
      <form className="dw-form" noValidate onSubmit={onSubmit}>
        <p data-testid="char-delete-warning">{format(vi.character.deleteWarning, { name: character.name })}</p>
        <TextField
          label={vi.character.deleteInput}
          testId="char-delete-input"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.currentTarget.value)}
        />
        {error !== null && (
          <FormMessage kind="error" testId="char-delete-error">
            {error}
          </FormMessage>
        )}
        <div className="dw-btn-row">
          <Button type="submit" variant="danger" testId="char-delete-confirm" disabled={!matches || pending}>
            {pending ? vi.common.processing : vi.character.deleteConfirm}
          </Button>
          <Button variant="secondary" testId="char-delete-cancel" onClick={onClose}>
            {vi.common.cancel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

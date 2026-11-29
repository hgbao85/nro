// Màn Tạo nhân vật (MASTER_SPEC.md Phần 4.5, P1-38): tên + tộc + ngoại hình, xem trước trực tiếp. Tên kiểm bằng
// CHÍNH `toCharacterName` của @dw/shared trước khi gửi (NT1-13); server kiểm lại và trả NAME_*/CHARACTER_LIMIT.
import type { Appearance, Race } from '@dw/shared';
import { CHARACTER_NAME_RAW_MAX_LEN, CreateCharacterRequestSchema, toCharacterName } from '@dw/shared';
import { useState, type FormEvent } from 'react';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { logoutSession } from '../../net/logout';
import { useCharacterStore } from '../../state/hooks';
import { showScreen } from '../../state/screen-store';
import { Button } from '../../ui/button';
import { describeError, errorCodeOf } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Panel } from '../../ui/panel';
import { TextField } from '../../ui/text-field';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { AppearanceForm } from './appearance-form';
import { createCharacter } from './character-actions';
import { CharacterPreview } from './character-preview';
import { RaceStats } from './race-stats';

/** Form mở ra chọn sẵn "Nam" và lựa chọn đầu tiên của mỗi mục (A-124). */
export const DEFAULT_APPEARANCE: Appearance = { gender: 'MALE', hairStyle: 0, hairColor: 0, outfitColor: 0 };
const NAME_ERROR_CODES = new Set(['NAME_INVALID', 'NAME_RESERVED', 'NAME_TAKEN']);

export function CharacterCreateScreen() {
  const count = useCharacterStore((s) => s.characters.length);
  const maxCharacters = useCharacterStore((s) => s.maxCharacters);
  const [name, setName] = useState('');
  const [race, setRace] = useState<Race>('HUMAN');
  const [appearance, setAppearance] = useState<Appearance>(DEFAULT_APPEARANCE);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useSubmitGuard();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      setError(null);
      const parsed = CreateCharacterRequestSchema.safeParse({ name, race, appearance });
      if (!parsed.success) {
        const nameIssue = parsed.error.issues.some((issue) => issue.path[0] === 'name');
        if (nameIssue) setNameError(vi.errors.NAME_INVALID);
        else setError(vi.errors.VALIDATION_FAILED);
        return;
      }
      const checked = toCharacterName(parsed.data.name);
      if (!checked.ok) {
        setNameError(vi.errors[checked.code]);
        return;
      }
      setNameError(null);
      try {
        await createCharacter({ name: checked.value.name, race, appearance });
        showScreen('character-select');
      } catch (err) {
        const code = errorCodeOf(err);
        if (NAME_ERROR_CODES.has(code)) setNameError(describeError(err));
        else setError(describeError(err));
      }
    });
  };

  const onLogout = () =>
    void run(async () => {
      try {
        await logoutSession();
      } catch (err) {
        setError(describeError(err));
      }
    });

  const previewLabel = `${vi.character.preview}: ${vi.character.races[race].name}, ${vi.character.genders[appearance.gender]}`;
  return (
    <main className="dw-screen dw-char-screen" data-testid="char-create-screen">
      <Panel title={vi.character.createTitle} className="dw-char-create">
        <p className="dw-field-hint" data-testid="char-slots">
          {format(vi.character.slots, { count, max: maxCharacters })}
        </p>
        <form className="dw-char-create-body" noValidate onSubmit={onSubmit}>
          <div className="dw-char-create-preview">
            <CharacterPreview
              race={race}
              appearance={appearance}
              scale={5}
              testId="char-create-preview"
              label={previewLabel}
            />
            <RaceStats race={race} />
          </div>
          <div className="dw-char-create-form">
            <TextField
              label={vi.character.nameLabel}
              hint={vi.character.nameHint}
              testId="char-create-name"
              name="character"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={CHARACTER_NAME_RAW_MAX_LEN}
              value={name}
              error={nameError}
              onChange={(e) => setName(e.currentTarget.value)}
            />
            <AppearanceForm
              race={race}
              appearance={appearance}
              onRaceChange={setRace}
              onAppearanceChange={setAppearance}
            />
            {error !== null && (
              <FormMessage kind="error" testId="char-create-error">
                {error}
              </FormMessage>
            )}
            <div className="dw-btn-row">
              <Button type="submit" testId="char-create-submit" disabled={pending} aria-busy={pending}>
                {pending ? vi.common.processing : vi.character.submit}
              </Button>
              {count > 0 ? (
                <Button variant="secondary" testId="char-create-cancel" onClick={() => showScreen('character-select')}>
                  {vi.common.cancel}
                </Button>
              ) : (
                <Button variant="secondary" testId="char-create-logout" disabled={pending} onClick={onLogout}>
                  {vi.character.logout}
                </Button>
              )}
            </div>
          </div>
        </form>
      </Panel>
    </main>
  );
}

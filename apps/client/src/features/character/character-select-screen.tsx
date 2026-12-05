// Màn Chọn nhân vật (MASTER_SPEC.md Phần 4.5): GET /api/characters khi vào màn; chưa có nhân vật thì chuyển thẳng
// sang Tạo nhân vật. "Vào game" ghi `selectedId` rồi sang màn Game (socket dùng `characterId` này). Rời màn Game vì kick
// hoặc từ chối kết nối thì hiện thông báo `char-select-notice` (A-222); nút "Vào game" chính là nút thử lại/vào lại.
import type { CharacterSummary } from '@dw/shared';
import { useCallback, useEffect, useState } from 'react';
import { format } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { logoutSession } from '../../net/logout';
import { characterStore } from '../../state/character-store';
import { useCharacterStore, useScreenStore } from '../../state/hooks';
import { showScreen, type ScreenNotice } from '../../state/screen-store';
import { Button } from '../../ui/button';
import { describeError } from '../../ui/error-text';
import { FormMessage } from '../../ui/form-message';
import { Logo } from '../../ui/logo';
import { Panel } from '../../ui/panel';
import { useSubmitGuard } from '../../ui/use-submit-guard';
import { loadCharacters } from './character-actions';
import { CharacterCard } from './character-card';
import { DeleteCharacterDialog } from './delete-character-dialog';

type LoadState = 'loading' | 'ready' | 'failed';

/** Nhãn nút `char-play` theo thông báo vừa rời màn Game (PROTOCOL.md mục 2.3, 5.15; A-222). */
function playLabel(notice: ScreenNotice | null): string {
  switch (notice) {
    case 'GAME_SERVER_FULL':
      return vi.common.retry;
    case 'KICKED_ELSEWHERE':
    case 'KICKED_VIOLATION':
    case 'KICKED_IDLE':
      return vi.character.playAgain;
    default:
      return vi.character.play;
  }
}

export function CharacterSelectScreen() {
  const characters = useCharacterStore((s) => s.characters);
  const maxCharacters = useCharacterStore((s) => s.maxCharacters);
  const selectedId = useCharacterStore((s) => s.selectedId);
  const notice = useScreenStore((s) => s.notice);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CharacterSummary | null>(null);
  const { pending, run } = useSubmitGuard();

  const load = useCallback(async () => {
    setLoadState('loading');
    setError(null);
    try {
      const list = await loadCharacters();
      if (list.length === 0) showScreen('character-create');
      else setLoadState('ready');
    } catch (err) {
      const message = describeError(err);
      if (message === null) return; // đã đổi màn (mất phiên, bảo trì)
      setError(message);
      setLoadState('failed');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onLogout = () =>
    void run(async () => {
      try {
        await logoutSession();
      } catch (err) {
        setError(describeError(err));
      }
    });

  const selected = characters.find((c) => c.id === selectedId) ?? null;
  return (
    <main className="dw-screen dw-char-screen" data-testid="char-select-screen">
      <Logo compact />
      <Panel title={vi.character.selectTitle} className="dw-char-select">
        {notice !== null && (
          <FormMessage kind="warning" testId="char-select-notice">
            {vi.notice[notice]}
          </FormMessage>
        )}
        {loadState === 'loading' && <p aria-live="polite">{vi.common.loading}</p>}
        {loadState === 'failed' && (
          <Button variant="secondary" testId="char-select-retry" onClick={() => void load()}>
            {vi.common.retry}
          </Button>
        )}
        {loadState === 'ready' && (
          <>
            <p className="dw-field-hint" data-testid="char-slots">
              {format(vi.character.slots, { count: characters.length, max: maxCharacters })}
              {characters.length >= maxCharacters && ` — ${vi.character.limitHint}`}
            </p>
            <ul className="dw-char-list" aria-label={vi.character.selectTitle}>
              {characters.map((c) => (
                <CharacterCard
                  key={c.id}
                  character={c}
                  selected={c.id === selectedId}
                  onSelect={() => characterStore.getState().select(c.id)}
                  onDelete={() => setDeleting(c)}
                />
              ))}
            </ul>
            <div className="dw-btn-row">
              <Button testId="char-play" disabled={selected === null} onClick={() => showScreen('game')}>
                {playLabel(notice)}
              </Button>
              <Button variant="secondary" testId="char-create" onClick={() => showScreen('character-create')}>
                {vi.character.create}
              </Button>
            </div>
          </>
        )}
        {error !== null && (
          <FormMessage kind="error" testId="char-select-error">
            {error}
          </FormMessage>
        )}
        <Button variant="link" testId="char-logout" disabled={pending} onClick={onLogout}>
          {vi.character.logout}
        </Button>
      </Panel>
      {deleting !== null && (
        <DeleteCharacterDialog
          character={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            if (characterStore.getState().characters.length === 0) showScreen('character-create');
          }}
        />
      )}
    </main>
  );
}

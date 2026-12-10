// Lớp phủ trạng thái của màn Game (C3.5): màn chờ `game-loading` tới khi thế giới hiện lần đầu; khung `game-error`
// khi có lỗi chặn (bản cũ, máy chủ lỗi, không tải được map, không tải được chunk, socket đã đóng sau lần đăng xuất lỗi
// A-310), mỗi loại chỉ có các nút làm được thật (D-07): tải lại trang, thử lại, về Chọn nhân vật.
import { vi } from '../i18n/vi';
import { useHudStore } from '../state/hooks';
import type { HudFatal } from '../state/hud-store';
import { Button } from '../ui/button';
import { FormMessage } from '../ui/form-message';
import { Panel } from '../ui/panel';
import { leaveToCharacterSelect } from './game-exit';
import type { GameSessionView } from './game-session';

interface FatalView {
  readonly message: string;
  readonly reload: boolean;
  readonly retry: boolean;
  readonly back: boolean;
}

function viewOf(fatal: HudFatal): FatalView {
  switch (fatal.kind) {
    case 'version':
      return { message: vi.boot.newVersionStuck, reload: true, retry: false, back: false };
    case 'server':
      return { message: vi.errors.INTERNAL, reload: false, retry: true, back: true };
    case 'map-load':
      return { message: vi.game.mapLoadFailed, reload: false, retry: true, back: true };
    case 'chunk':
      return { message: vi.game.loadFailed, reload: true, retry: false, back: false };
    case 'closed':
      return { message: vi.game.connectionClosed, reload: false, retry: true, back: true };
  }
}

export interface GameStatusOverlayProps {
  /** null khi phiên chưa dựng xong (chưa có gì để thử lại). */
  session: Pick<GameSessionView, 'retryNow'> | null;
}

export function GameStatusOverlay({ session }: GameStatusOverlayProps) {
  const fatal = useHudStore((s) => s.fatal);
  const worldShown = useHudStore((s) => s.worldShown);

  if (fatal === null) {
    if (worldShown) return null;
    return (
      <div className="dw-game-loading" data-testid="game-loading" role="status" aria-live="polite">
        {vi.game.loading}
      </div>
    );
  }
  const view = viewOf(fatal);
  return (
    <div className="dw-game-overlay">
      <Panel title={vi.game.errorTitle} testId="game-error" className="dw-game-error">
        <FormMessage kind="error" testId="game-error-message">
          {view.message}
        </FormMessage>
        <div className="dw-btn-row">
          {view.reload && (
            <Button testId="game-reload" onClick={() => window.location.reload()}>
              {vi.game.reload}
            </Button>
          )}
          {view.retry && session !== null && (
            <Button testId="game-retry" onClick={() => session.retryNow()}>
              {vi.game.retry}
            </Button>
          )}
          {view.back && (
            <Button variant="secondary" testId="game-back" onClick={() => leaveToCharacterSelect()}>
              {vi.game.backToSelect}
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}

// Màn chờ lúc mở trang: kiểm bản client rồi kiểm phiên bằng refresh; lỗi tạm thời (máy chủ bận, mạng) thì báo và cho
// thử lại; đã có bản mới thì báo đang tải lại (hoặc, khi tải lại rồi mà vẫn bản cũ, cho người chơi tự tải lại).
import { useCallback, useEffect, useState } from 'react';
import { WorldBackdrop } from '../features/auth/world-backdrop';
import { errorText } from '../i18n/format';
import { vi } from '../i18n/vi';
import { Button } from '../ui/button';
import { FormMessage } from '../ui/form-message';
import { Logo } from '../ui/logo';
import { Panel } from '../ui/panel';
import { type BootResult, runBoot } from './boot';

type BootView = { kind: 'loading' } | Exclude<BootResult, { kind: 'done' }>;

function BootBody({ view, onRetry }: { view: BootView; onRetry: () => void }) {
  switch (view.kind) {
    case 'loading':
      return (
        <p className="dw-boot-loading" aria-live="polite">
          {vi.boot.loading}
        </p>
      );
    case 'outdated':
      return view.reloading ? (
        <p className="dw-boot-loading" aria-live="polite" data-testid="boot-new-version">
          {vi.boot.newVersion}
        </p>
      ) : (
        <Panel title={vi.boot.newVersionTitle}>
          <FormMessage kind="error" testId="boot-new-version">
            {vi.boot.newVersionStuck}
          </FormMessage>
          <Button testId="boot-reload" onClick={() => window.location.reload()}>
            {vi.boot.reload}
          </Button>
        </Panel>
      );
    case 'failed':
      return (
        <Panel title={vi.boot.failed}>
          <FormMessage kind="error" testId="boot-error">
            {errorText(view.code)}
          </FormMessage>
          <Button testId="boot-retry" onClick={onRetry}>
            {vi.common.retry}
          </Button>
        </Panel>
      );
  }
}

export function BootScreen() {
  const [view, setView] = useState<BootView>({ kind: 'loading' });

  const start = useCallback(() => {
    setView({ kind: 'loading' });
    void runBoot().then((result) => {
      if (result.kind !== 'done') setView(result);
    });
  }, []);

  useEffect(start, [start]);

  return (
    <main className="dw-screen dw-auth dw-screen-center" data-testid="boot-screen">
      <WorldBackdrop />
      <Logo />
      <div className="dw-auth-column">
        <BootBody view={view} onRetry={start} />
      </div>
    </main>
  );
}

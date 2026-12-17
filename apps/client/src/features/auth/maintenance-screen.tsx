// Màn bảo trì (ARCHITECTURE.md mục 6.2, 13.4; PROTOCOL.md mục 2.3): tới đây khi refresh hoặc kết nối game trả
// MAINTENANCE. Gọi GET /api/public/status mỗi 30 s; hết bảo trì thì lấy lại phiên bằng refresh → chọn nhân vật
// (refresh lỗi thì phân nhánh như mọi nơi khác, lỗi tạm thời thì chờ lượt sau).
import { useCallback, useEffect, useState } from 'react';
import { format, formatClock, formatDateTime } from '../../i18n/format';
import { vi } from '../../i18n/vi';
import { authClient } from '../../net/clients';
import { handleRefreshFailure } from '../../net/refresh-failure';
import { useStatusStore } from '../../state/hooks';
import { screenStore, showScreen } from '../../state/screen-store';
import { statusStore } from '../../state/status-store';
import { Button } from '../../ui/button';
import { Panel } from '../../ui/panel';
import { AuthLayout } from './auth-layout';
import { loadPublicStatus } from './public-status';

export const MAINTENANCE_POLL_MS = 30_000;

export function MaintenanceScreen() {
  const maintenance = useStatusStore((s) => s.status?.maintenance ?? null);
  const fetchedAt = useStatusStore((s) => s.fetchedAt);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const ok = await loadPublicStatus();
      if (!ok || statusStore.getState().status?.maintenance.active !== false) return;
      try {
        await authClient.getAccessToken();
        // Refresh có thể trả lời rất muộn (không có hạn, A-355): người chơi đã rời màn này thì không kéo về Chọn nhân vật.
        if (screenStore.getState().screen === 'maintenance') showScreen('character-select');
      } catch (err) {
        handleRefreshFailure(err); // MAINTENANCE → ở lại; 401 → Login; lỗi tạm thời → chờ lượt sau
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void check();
    const timer = setInterval(() => void check(), MAINTENANCE_POLL_MS);
    return () => clearInterval(timer);
  }, [check]);

  const endsAt = maintenance?.endsAt != null ? formatDateTime(maintenance.endsAt) : null;
  return (
    <AuthLayout testId="maintenance-screen">
      <Panel title={vi.maintenance.title}>
        <p>{vi.maintenance.body}</p>
        {maintenance?.message != null && (
          <p className="dw-announcement-body" data-testid="maintenance-message">
            {maintenance.message}
          </p>
        )}
        {endsAt !== null && <p className="dw-field-hint">{format(vi.maintenance.expectedEnd, { time: endsAt })}</p>}
        {fetchedAt !== null && (
          <p className="dw-field-hint" aria-live="polite">
            {checking ? vi.common.loading : format(vi.maintenance.lastChecked, { time: formatClock(fetchedAt) })}
          </p>
        )}
        <Button variant="secondary" testId="maintenance-to-login" onClick={() => showScreen('login')}>
          {vi.maintenance.toLogin}
        </Button>
      </Panel>
    </AuthLayout>
  );
}

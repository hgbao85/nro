// Hộp thoại bị ngắt trong màn Game (P1-49, AR-16, A-312): hiện khi server kick vì đăng nhập nơi khác, gửi dữ liệu
// không hợp lệ (cả lý do lạ) hoặc không hoạt động quá lâu. Chữ lấy từ `vi.notice[reason]`; `kicked.message` của server
// không bao giờ hiển thị. "Về chọn nhân vật" luôn có; "Vào lại" chỉ khi bị ngắt vì không hoạt động (dựng lại màn Game
// cùng nhân vật). Esc, bấm nền hoặc nút X = "Về chọn nhân vật". Tầng z-index 65: trên cửa sổ HUD (50) và màn chờ
// `game-loading` (60), dưới khung `game-error` (70). Socket đã đóng khi hộp thoại hiện (client không tự nối lại).
import { vi } from '../../i18n/vi';
import type { KickedDialogReason } from '../../state/hud-store';
import { Button } from '../../ui/button';
import { Modal } from '../../ui/modal';
import './system-notice.css';

export interface KickedDialogProps {
  reason: KickedDialogReason;
  onBack: () => void;
  onReenter: () => void;
}

export function KickedDialog({ reason, onBack, onReenter }: KickedDialogProps) {
  const canReenter = reason === 'KICKED_IDLE';
  return (
    <Modal
      title={vi.kicked.title}
      testId="kicked-dialog"
      onClose={onBack}
      layerClassName="dw-kicked-layer"
      dataAttributes={{ 'data-reason': reason }}
      footer={
        <>
          {canReenter && (
            <Button testId="kicked-dialog-reenter" onClick={onReenter}>
              {vi.kicked.reenter}
            </Button>
          )}
          <Button variant={canReenter ? 'secondary' : 'primary'} testId="kicked-dialog-back" onClick={onBack}>
            {vi.kicked.back}
          </Button>
        </>
      }
    >
      <p className="dw-kicked-message" data-testid="kicked-dialog-message">
        {vi.notice[reason]}
      </p>
    </Modal>
  );
}

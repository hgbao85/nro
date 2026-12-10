// @vitest-environment jsdom
// Hộp thoại bị ngắt (P1-49, AR-16, A-312): `kicked-dialog` mang `data-reason`, chữ từ `vi.notice[reason]`, nút "Về chọn
// nhân vật" luôn có, "Vào lại" chỉ khi bị ngắt vì không hoạt động; Esc, bấm nền, nút X đều là "Về chọn nhân vật"; nằm
// ở tầng riêng (z-index 65) trên cửa sổ HUD và màn chờ.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vi as text } from '../../i18n/vi';
import type { KickedDialogReason } from '../../state/hud-store';
import { KickedDialog } from './kicked-dialog';

afterEach(() => {
  cleanup();
});

function renderDialog(reason: KickedDialogReason) {
  const onBack = vi.fn();
  const onReenter = vi.fn();
  const view = render(<KickedDialog reason={reason} onBack={onBack} onReenter={onReenter} />);
  return { onBack, onReenter, view };
}

const buttonIds = () =>
  within(screen.getByTestId('kicked-dialog'))
    .getAllByRole('button')
    .map((b) => b.getAttribute('data-testid'));

describe('KickedDialog', () => {
  it.each(['KICKED_ELSEWHERE', 'KICKED_VIOLATION'] as const)('%s: chỉ có nút về chọn nhân vật', (reason) => {
    const { onBack, onReenter, view } = renderDialog(reason);
    const dialog = screen.getByTestId('kicked-dialog');
    expect(dialog.getAttribute('data-reason')).toBe(reason);
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(within(dialog).getByRole('heading').textContent).toBe(text.kicked.title);
    expect(screen.getByTestId('kicked-dialog-message').textContent).toBe(text.notice[reason]);
    expect(buttonIds()).toEqual(['kicked-dialog-close', 'kicked-dialog-back']);
    expect(screen.queryByTestId('kicked-dialog-reenter')).toBeNull();
    const back = screen.getByTestId('kicked-dialog-back');
    expect(back.textContent).toBe(text.kicked.back);
    fireEvent.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onReenter).not.toHaveBeenCalled();
    expect(view.container.querySelector('.dw-modal-backdrop.dw-kicked-layer')).not.toBeNull();
  });

  it('KICKED_IDLE: có thêm "Vào lại"', () => {
    const { onBack, onReenter } = renderDialog('KICKED_IDLE');
    expect(screen.getByTestId('kicked-dialog').getAttribute('data-reason')).toBe('KICKED_IDLE');
    expect(screen.getByTestId('kicked-dialog-message').textContent).toBe(text.notice.KICKED_IDLE);
    expect(buttonIds()).toEqual(['kicked-dialog-close', 'kicked-dialog-reenter', 'kicked-dialog-back']);
    const reenter = screen.getByTestId('kicked-dialog-reenter');
    expect(reenter.textContent).toBe(text.kicked.reenter);
    fireEvent.click(reenter);
    expect(onReenter).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('Esc, bấm nền, nút X đều là về chọn nhân vật', () => {
    const { onBack, onReenter, view } = renderDialog('KICKED_IDLE');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledTimes(1);
    const backdrop = view.container.querySelector('.dw-modal-backdrop');
    if (backdrop === null) throw new Error('thiếu nền hộp thoại');
    fireEvent.click(backdrop);
    expect(onBack).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTestId('kicked-dialog'));
    expect(onBack).toHaveBeenCalledTimes(2); // bấm trong hộp thoại không đóng
    fireEvent.click(screen.getByTestId('kicked-dialog-close'));
    expect(onBack).toHaveBeenCalledTimes(3);
    expect(onReenter).not.toHaveBeenCalled();
  });

  it('focus vào hộp thoại khi mở', () => {
    renderDialog('KICKED_ELSEWHERE');
    expect(document.activeElement).toBe(screen.getByTestId('kicked-dialog'));
  });
});

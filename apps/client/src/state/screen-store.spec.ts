// screen-store (ARCHITECTURE.md mục 6.2): đổi màn kèm thông báo/token; `remount` tăng `nonce` để app.tsx dựng lại màn
// hiện tại từ đầu ("Vào lại" của `kicked-dialog`, A-312), đổi màn thường giữ nguyên `nonce`.
import { describe, expect, it } from 'vitest';
import { createScreenStore } from './screen-store';

describe('screenStore', () => {
  it('trạng thái đầu và đổi màn kèm thông báo, token', () => {
    const store = createScreenStore();
    expect(store.getState()).toMatchObject({ screen: 'boot', notice: null, resetToken: null, nonce: 0 });
    store.getState().showScreen('character-select', { notice: 'KICKED_CHARACTER_DELETED' });
    expect(store.getState()).toMatchObject({ screen: 'character-select', notice: 'KICKED_CHARACTER_DELETED' });
    store.getState().showScreen('reset-password', { resetToken: 'abc' });
    expect(store.getState()).toMatchObject({ screen: 'reset-password', notice: null, resetToken: 'abc' });
    store.getState().clearNotice();
    expect(store.getState().notice).toBeNull();
  });

  it('remount tăng nonce (kể cả khi đang ở đúng màn đó); đổi màn thường không tăng', () => {
    const store = createScreenStore('game');
    store.getState().showScreen('game');
    expect(store.getState().nonce).toBe(0);
    store.getState().showScreen('game', { remount: true });
    expect(store.getState()).toMatchObject({ screen: 'game', nonce: 1 });
    store.getState().showScreen('character-select');
    expect(store.getState().nonce).toBe(1);
    store.getState().showScreen('game', { remount: true });
    store.getState().showScreen('game', { remount: false });
    expect(store.getState()).toMatchObject({ screen: 'game', nonce: 2 });
  });
});

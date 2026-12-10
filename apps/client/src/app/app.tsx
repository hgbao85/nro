// App shell + router màn hình (ARCHITECTURE.md mục 6.2): Boot → Login → CharacterSelect → Game, cùng các màn
// Đăng ký, Quên/Đặt lại mật khẩu, Bảo trì, Tạo nhân vật. Màn hiện tại nằm trong screen-store (vanilla) để net/ và
// game/ cũng đổi màn được. Đổi màn thì cuộn về đầu trang: router không đổi URL nên trình duyệt không tự làm, và màn
// mới phải mở từ tiêu đề, ô nhập đầu tiên và thông báo trạng thái (A-161, màn ngang thấp phải cuộn). Màn nằm trong một
// Fragment có key = `nonce`: "Vào lại" của `kicked-dialog` tăng `nonce` để dựng lại màn Game với phiên mới (A-312).
import { Fragment, type ReactElement, useLayoutEffect } from 'react';
import { ForgotPasswordScreen } from '../features/auth/forgot-password-screen';
import { LoginScreen } from '../features/auth/login-screen';
import { MaintenanceScreen } from '../features/auth/maintenance-screen';
import { RegisterScreen } from '../features/auth/register-screen';
import { ResetPasswordScreen } from '../features/auth/reset-password-screen';
import { CharacterCreateScreen } from '../features/character/character-create-screen';
import { CharacterSelectScreen } from '../features/character/character-select-screen';
import { useScreenStore } from '../state/hooks';
import type { ScreenId } from '../state/screen-store';
import { BootScreen } from './boot-screen';
import { GameScreen } from './game-screen';

const SCREENS: Readonly<Record<ScreenId, () => ReactElement>> = {
  boot: () => <BootScreen />,
  login: () => <LoginScreen />,
  register: () => <RegisterScreen />,
  'forgot-password': () => <ForgotPasswordScreen />,
  'reset-password': () => <ResetPasswordScreen />,
  maintenance: () => <MaintenanceScreen />,
  'character-select': () => <CharacterSelectScreen />,
  'character-create': () => <CharacterCreateScreen />,
  game: () => <GameScreen />,
};

export function App() {
  const screen = useScreenStore((s) => s.screen);
  const nonce = useScreenStore((s) => s.nonce);
  useLayoutEffect(() => {
    const root = document.scrollingElement ?? document.documentElement;
    root.scrollTop = 0;
    root.scrollLeft = 0;
  }, [screen, nonce]);
  return <Fragment key={nonce}>{SCREENS[screen]()}</Fragment>;
}

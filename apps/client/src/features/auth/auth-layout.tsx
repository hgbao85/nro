// Bố cục chung của Đăng nhập/Đăng ký/Quên mật khẩu/Đặt lại/Bảo trì: hình nền, logo, cột nội dung cuộn được.
// Dùng được cả màn hình dọc lẫn ngang, từ 360 px chiều rộng (MASTER_SPEC.md Phần 3, A-92). `aside` (thông báo) đứng
// cạnh form khi đủ rộng, xuống dưới form khi hẹp, để form luôn ở đầu (màn ngang thấp 740×360 không phải cuộn tìm).
import type { ReactNode } from 'react';
import { Logo } from '../../ui/logo';
import { WorldBackdrop } from './world-backdrop';

export interface AuthLayoutProps {
  testId: string;
  children: ReactNode;
  aside?: ReactNode;
}

export function AuthLayout({ testId, children, aside }: AuthLayoutProps) {
  return (
    <main className="dw-screen dw-auth" data-testid={testId}>
      <WorldBackdrop />
      <Logo />
      <div className={`dw-auth-column${aside !== undefined ? ' dw-auth-split' : ''}`}>
        <div className="dw-auth-main">{children}</div>
        {aside !== undefined && <aside className="dw-auth-aside">{aside}</aside>}
      </div>
    </main>
  );
}

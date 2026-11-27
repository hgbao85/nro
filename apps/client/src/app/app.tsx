import { vi } from '../i18n/vi';

// Khung M1: chỉ có màn chờ. Màn Đăng nhập/Chọn nhân vật/Game thêm ở M2–M3 (ROADMAP mục 5).
export function App() {
  return (
    <main data-testid="boot-screen" style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <h1>{vi.app.title}</h1>
      <p>{vi.boot.loading}</p>
    </main>
  );
}

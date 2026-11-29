// Logo chữ "Dragon World" dựng bằng CSS (ASSETS.md mục 4.11, AS-007): không ảnh bitmap, không biểu tượng của tác phẩm
// khác. Khi font AS-008 được thêm, chỉ cần đổi biến `--dw-font-ui`.
import { vi } from '../i18n/vi';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <header className={`dw-logo${compact ? ' dw-logo-compact' : ''}`}>
      <h1 className="dw-logo-title">{vi.app.title}</h1>
      {!compact && <p className="dw-logo-tagline">{vi.app.tagline}</p>}
    </header>
  );
}

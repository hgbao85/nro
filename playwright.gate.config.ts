// Gate hành vi `pnpm test:e2e` (NT1-05, A-383): đúng cấu hình của playwright.config.ts, chỉ thêm một điều: project
// `webkit` chạy sau cùng, khi Playwright đã dừng mọi worker và trình duyệt của `chromium`, `firefox`. Trên máy dev,
// tiến trình của WebKit có lúc chết ngay khi tạo trang nếu khởi động cùng lúc với trình duyệt khác. Project phụ thuộc
// luôn chạy đủ test, không theo bộ lọc file hay `--grep` của dòng lệnh, nên file này chỉ dùng cho lượt chạy cả bộ;
// chạy vài spec thì dùng playwright.config.ts (`pnpm test:playwright <file>`). Lượt nào `chromium` hoặc `firefox` có
// test hỏng thì `webkit` không chạy (báo "did not run").
import { defineConfig } from '@playwright/test';
import gate from './playwright.config';

export default defineConfig({
  ...gate,
  projects: (gate.projects ?? []).map((project) =>
    project.name === 'webkit' ? { ...project, dependencies: ['chromium', 'firefox'] } : project,
  ),
});

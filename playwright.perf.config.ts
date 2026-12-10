// Đo hiệu năng `pnpm test:perf` (QA-P1-12; ROADMAP NT1-05, mục 6 "Số đo hiệu năng"): dùng lại toàn bộ cấu hình gate
// (playwright.config.ts: webServer, globalSetup, cổng, env server) nhưng chỉ có project `perf` trên Chromium, một
// worker, chạy tuần tự, khi máy rảnh. Chạy test tag `@sla` (kịch bản của gate, so với đúng ngưỡng SLA của tài liệu) và
// `@perf` (chỉ để đo: dự đoán 2 phút P1-42, D-01 NT1-23). Chỉ Chromium: số đo phụ thuộc trình dựng hình của trình
// duyệt và cần một cấu hình cố định để so giữa các lần đo; Firefox/WebKit đã chạy cùng kịch bản ở gate. Dùng
// Chromium bản đầy đủ ở chế độ headless mới, dựng hình bằng GPU (A-353): không mở cửa sổ nên không giành focus bàn
// phím, mà FPS vẫn như trên desktop (bản headless mặc định dựng bằng phần mềm, chỉ khoảng 15 fps). Cuối lượt,
// support/perf-reporter.ts in bảng số đo kèm mức bận CPU và ghi test-results/perf-summary.json.
import { defineConfig } from '@playwright/test';
import gate, { PERF_CHROMIUM_USE } from './playwright.config';

export default defineConfig({
  ...gate,
  fullyParallel: false,
  workers: 1,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report/perf' }],
    ['./e2e/support/perf-reporter.ts'],
  ],
  projects: [{ name: 'perf', grep: [/@perf/, /@sla/], use: PERF_CHROMIUM_USE }],
});

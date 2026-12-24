// Gate hành vi `pnpm test:e2e` (NT1-05): đúng cấu hình của playwright.config.ts, chỉ đổi thứ tự chạy, không đổi
// ngưỡng, số lượt hay test nào:
// 1. `chromium` và `firefox` chạy song song (2 worker), trừ các test NT1-30 mất mạng (`NT1_30_NETWORK`);
// 2. các test NT1-30 đó chạy riêng 1 worker, trên Chromium (`chromium-net`) rồi Firefox (`firefox-net`), khi không còn
//    trình duyệt nào khác chạy (A-387): kết quả của chúng phụ thuộc client nối lại trước grace 10 s, trong khi tranh
//    CPU với các spec nặng ở pha 1 kéo dài handshake (đo được tới 2,6 s) và mốc thử lại;
// 3. `webkit` chạy sau cùng, 1 worker, đủ mọi test (A-383: trên máy dev tiến trình của WebKit có lúc chết ngay khi tạo
//    trang nếu khởi động cùng lúc với trình duyệt khác).
// Project phụ thuộc luôn chạy đủ test, không theo bộ lọc file hay `--grep` của dòng lệnh, nên file này chỉ dùng cho
// lượt chạy cả bộ; chạy vài spec thì dùng playwright.config.ts (`pnpm test:playwright <file>`), ở đó test NT1-30 nằm
// trong project `chromium`, `firefox`, `webkit` như mọi test khác. Một pha có test hỏng thì các pha sau không chạy
// (báo "did not run").
import { defineConfig, type Project } from '@playwright/test';
import gate from './playwright.config';

/** Test NT1-30 mất mạng: cắt mạng thật (cả ma trận tuỳ chọn) ở network-cut.spec.ts, "mạng treo" ở reconnect.spec.ts. */
const NT1_30_NETWORK = /NT1-30 (cắt mạng thật|ma trận cắt mạng|mạng treo)/;

function withInvert(current: Project['grepInvert'], extra: RegExp): RegExp[] {
  if (current === undefined) return [extra];
  return [...(Array.isArray(current) ? current : [current]), extra];
}

function projectOf(name: string): Project {
  const project = (gate.projects ?? []).find((p) => p.name === name);
  if (project === undefined) throw new Error(`playwright.gate.config.ts: playwright.config.ts thiếu project "${name}"`);
  return project;
}

const chromium = projectOf('chromium');
const firefox = projectOf('firefox');
const webkit = projectOf('webkit');

export default defineConfig({
  ...gate,
  projects: [
    { ...chromium, grepInvert: withInvert(chromium.grepInvert, NT1_30_NETWORK) },
    { ...firefox, grepInvert: withInvert(firefox.grepInvert, NT1_30_NETWORK) },
    { ...chromium, name: 'chromium-net', grep: NT1_30_NETWORK, workers: 1, dependencies: ['chromium', 'firefox'] },
    { ...firefox, name: 'firefox-net', grep: NT1_30_NETWORK, workers: 1, dependencies: ['chromium-net'] },
    { ...webkit, dependencies: ['firefox-net'] },
  ],
});

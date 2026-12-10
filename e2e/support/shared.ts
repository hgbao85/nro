// Giá trị runtime của @dw/shared cho spec E2E. Mã nguồn `packages/shared/src` nằm trong package CommonJS (package.json
// không có "type": "module"), nên từ file ESM của e2e không import có tên được (Node chỉ thấy default export): nạp
// bằng require của Playwright giống e2e/global-setup.ts. Hằng số luôn lấy từ đây, không khai báo lại (CLAUDE.md).
// Import kiểu (`import type`) từ packages/shared vẫn dùng trực tiếp được.
import { createRequire } from 'node:module';

const loadShared = createRequire(import.meta.url);

export const sharedGame = loadShared(
  '../../packages/shared/src/constants/game',
) as typeof import('../../packages/shared/src/constants/game');

export const sharedNet = loadShared(
  '../../packages/shared/src/constants/net',
) as typeof import('../../packages/shared/src/constants/net');

export const sharedProgression = loadShared(
  '../../packages/shared/src/config/progression',
) as typeof import('../../packages/shared/src/config/progression');

export const sharedStats = loadShared(
  '../../packages/shared/src/character/stats',
) as typeof import('../../packages/shared/src/character/stats');

export const sharedChatText = loadShared(
  '../../packages/shared/src/protocol/chat-text',
) as typeof import('../../packages/shared/src/protocol/chat-text');

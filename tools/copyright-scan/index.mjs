#!/usr/bin/env node
// `pnpm lint:copyright` (P1-06, D-22): quét bản quyền toàn repo theo docs/LEGAL.md mục 2, 3 và 5.
// Mã thoát: 0 = sạch, 1 = có kết quả, 2 = không đọc được danh sách từ hoặc lỗi khác.
// Tuỳ chọn (dùng cho test): --root <thư mục repo> (mặc định gốc repo), --legal <file> (mặc định <root>/docs/LEGAL.md).
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { TermsError } from './legal-terms.mjs';
import { formatHit, scanRepo } from './scan.mjs';

const DEFAULT_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

async function main() {
  const { values } = parseArgs({
    options: { root: { type: 'string' }, legal: { type: 'string' } },
    allowPositionals: false,
  });
  const root = resolve(values.root ?? DEFAULT_ROOT);
  const legalPath = resolve(values.legal ?? resolve(root, 'docs', 'LEGAL.md'));
  const { hits, files } = await scanRepo({ root, legalPath });
  if (hits.length === 0) {
    console.log(`Quét bản quyền: ${files} file, không có kết quả.`);
    return 0;
  }
  for (const hit of hits) console.error(formatHit(hit));
  console.error(`Quét bản quyền: ${files} file, ${hits.length} kết quả. Đổi tên hoặc viết lại câu (LEGAL.md mục 5).`);
  return 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  const prefix = error instanceof TermsError ? 'Danh sách từ trong docs/LEGAL.md không hợp lệ: ' : '';
  console.error(`LỖI quét bản quyền: ${prefix}${message}`);
  process.exitCode = 2;
}

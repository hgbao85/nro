#!/usr/bin/env node
// `pnpm scan:bundle` (P1-50; NT1-40, NT1-46; ROADMAP mục 6). Script gốc build bản production của client trước
// (`pnpm --filter @dw/client exec vite build`: cùng bundle với bước client của `pnpm build`, chỉ bỏ `tsc --noEmit` vốn
// không sinh file; Vite nạp @dw/shared từ source TS qua alias nên không cần `build:shared`) rồi chạy file này để quét
// apps/client/dist, trừ dist/e2e (scan.mjs). Như `pnpm build`, bước build xoá cả apps/client/dist/e2e: không chạy cùng
// lúc với Playwright. Secret lấy từ env của tiến trình, apps/server/.env, .env.example và mặc định dev (secrets.mjs).
// Chỉ in tên biến và nguồn, không bao giờ in giá trị. Ghi báo cáo JSON (không chứa giá trị) cho báo cáo nghiệm thu,
// mặc định test-results/bundle-scan.json.
// Mã thoát: 0 = sạch, 1 = có phát hiện, 2 = chưa có bản build (thiếu dist/index.html) hoặc lỗi khác.
// Tuỳ chọn (dùng cho test): --root <thư mục repo>, --dist <thư mục build>, --report <file JSON>.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { newerSources } from './freshness.mjs';
import { DEBUG_GLOBAL, EXCLUDED_DIRS, formatFinding, scanDist } from './scan.mjs';
import { collectSecrets, describeSecrets } from './secrets.mjs';

const DEFAULT_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** Đường dẫn hiển thị, luôn dùng dấu `/`: tương đối so với gốc repo nếu nằm trong gốc, ngược lại tuyệt đối. */
function displayPath(root, path) {
  const rel = relative(root, path);
  const shown = rel !== '' && !rel.startsWith('..') && !isAbsolute(rel) ? rel : path;
  return shown.split(sep).join('/');
}

function secretSources(root) {
  const server = resolve(root, 'apps', 'server');
  const source = (...parts) => {
    const path = resolve(server, ...parts);
    return { path, label: displayPath(root, path) };
  };
  return {
    envFiles: [source('.env'), source('.env.example')],
    defaultsFile: source('src', 'infra', 'config', 'dev-defaults.ts'),
  };
}

async function writeReport(path, report) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(report, null, 2)}\n`);
}

async function main() {
  const { values } = parseArgs({
    options: { root: { type: 'string' }, dist: { type: 'string' }, report: { type: 'string' } },
    allowPositionals: false,
  });
  const root = resolve(values.root ?? DEFAULT_ROOT);
  const dist = resolve(values.dist ?? resolve(root, 'apps', 'client', 'dist'));
  const reportPath = resolve(values.report ?? resolve(root, 'test-results', 'bundle-scan.json'));
  const distLabel = displayPath(root, dist);
  const devEnv = process.env.NODE_ENV === 'development';
  if (devEnv) {
    console.warn('Cảnh báo: NODE_ENV=development làm `vite build` ra bản dev (A-176); bỏ biến này rồi chạy lại.');
  }
  const indexHtml = resolve(dist, 'index.html');
  if (!existsSync(indexHtml)) {
    console.error(
      `LỖI quét bundle: chưa có ${distLabel}/index.html. Chạy \`pnpm scan:bundle\` (tự build trước khi quét).`,
    );
    return 2;
  }
  const stale = await newerSources(root, indexHtml);
  if (stale.length > 0) {
    console.warn(
      `Cảnh báo: ${stale.length} file nguồn sửa sau ${distLabel}/index.html (ví dụ ${stale[0]}); bản build có thể cũ, chạy \`pnpm scan:bundle\`.`,
    );
  }

  const secretSet = collectSecrets({ env: process.env, ...secretSources(root) });
  const checked = describeSecrets(secretSet);
  const { files, bytes, findings } = await scanDist({ dist, secrets: secretSet.secrets });
  const excluded = EXCLUDED_DIRS.map((dir) => `${distLabel}/${dir}/`);
  await writeReport(reportPath, {
    tool: 'bundle-scan',
    generatedAt: new Date().toISOString(),
    dist: distLabel,
    excluded,
    nodeEnv: process.env.NODE_ENV ?? null,
    files: files.length,
    bytes,
    scannedFiles: files,
    debugGlobal: DEBUG_GLOBAL,
    secretKeys: checked,
    sources: { read: secretSet.read, missing: secretSet.missing },
    staleSources: stale.length,
    findings,
    ok: findings.length === 0,
  });

  console.log(`Quét bundle ${distLabel} (bỏ qua ${excluded.join(', ')}): ${files.length} file, ${bytes} byte.`);
  console.log(`NT1-40: tìm chuỗi ${DEBUG_GLOBAL}, chunk dw-debug, source map.`);
  console.log('NT1-46: giá trị secret (chỉ in tên biến và nguồn):');
  for (const { key, sources } of checked) {
    console.log(`  ${key}: ${sources.length > 0 ? `nguồn ${sources.join(', ')}` : 'không nguồn nào đặt giá trị'}`);
  }
  if (secretSet.missing.length > 0) console.log(`  (không có file: ${secretSet.missing.join(', ')})`);
  console.log(`Báo cáo: ${displayPath(root, reportPath)}`);
  if (findings.length === 0) {
    console.log('Quét bundle: không có phát hiện.');
    return 0;
  }
  for (const finding of findings) console.error(formatFinding(finding, distLabel));
  console.error(`Quét bundle: ${findings.length} phát hiện.`);
  if (findings.some((f) => f.kind === 'secret')) {
    console.error(
      'Gợi ý: secret quá ngắn có thể trùng ngẫu nhiên với mã của bundle; đặt secret dài hơn (AR-20) rồi quét lại.',
    );
  }
  if (devEnv && findings.some((f) => f.kind !== 'secret')) {
    console.error('Gợi ý: bản build này là bản dev vì NODE_ENV=development (A-176).');
  }
  return 1;
}

try {
  process.exitCode = await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`LỖI quét bundle: ${message}`);
  process.exitCode = 2;
}

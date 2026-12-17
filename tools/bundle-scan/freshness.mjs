// Bản build có thể cũ: file nguồn nào của client (và của @dw/shared mà client nhúng) sửa sau dist/index.html. Chỉ để
// cảnh báo: `pnpm scan:bundle` luôn build lại ngay trước khi quét; lệnh này giúp khi chạy thẳng index.mjs trên một dist
// cũ. File test (`*.spec.*`) không vào bundle nên không tính. Thư mục nguồn không có (repo giả của test) thì bỏ qua.
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const SOURCE_DIRS = ['apps/client/src', 'apps/client/public', 'packages/shared/src', 'packages/shared/content'];
const SOURCE_FILES = ['apps/client/index.html', 'apps/client/vite.config.ts', 'apps/client/package.json'];
const IGNORED = /(^|\/)node_modules(\/|$)|\.spec\.[cm]?[jt]sx?$/;

async function mtimeOrNull(path) {
  try {
    return (await stat(path)).mtimeMs;
  } catch {
    return null;
  }
}

async function walk(root, rel, out) {
  let entries;
  try {
    entries = await readdir(join(root, rel), { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const childRel = `${rel}/${entry.name}`;
    if (IGNORED.test(childRel)) continue;
    if (entry.isDirectory()) await walk(root, childRel, out);
    else if (entry.isFile()) out.push(childRel);
  }
}

/**
 * File nguồn (đường dẫn tương đối so với `root`, dấu `/`) có mtime mới hơn `builtFile`; rỗng khi không đọc được
 * `builtFile`.
 * @returns {Promise<string[]>}
 */
export async function newerSources(root, builtFile) {
  const builtAt = await mtimeOrNull(builtFile);
  if (builtAt === null) return [];
  const candidates = [...SOURCE_FILES];
  for (const dir of SOURCE_DIRS) await walk(root, dir, candidates);
  const newer = [];
  for (const rel of candidates) {
    const at = await mtimeOrNull(join(root, rel));
    if (at !== null && at > builtAt) newer.push(rel);
  }
  return newer.sort();
}

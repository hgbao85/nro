// Duyệt cây thư mục của repo cho máy quét bản quyền.
// Bỏ qua: thư mục `.git`, `node_modules`, `dist`, `coverage`, `playwright-report`, `test-results` (ở mọi cấp)
// và đúng một file `docs/LEGAL.md` (D-22). Không đi theo symlink/junction (tránh vòng lặp, tránh quét ra
// ngoài repo). Mọi thư mục khác đều được quét, kể cả `qa/` và `docs/qa/` (chỉ đọc).
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

export const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', 'playwright-report', 'test-results']);
export const SKIPPED_FILE = 'docs/LEGAL.md';

/**
 * @typedef {{ relPath: string, absPath: string, segment: string, isDir: boolean }} WalkEntry
 * `relPath` dùng dấu `/`; `segment` là tên của chính file/thư mục.
 */

/**
 * @param {string} root
 * @returns {AsyncGenerator<WalkEntry>}
 */
export async function* walkRepo(root) {
  yield* walkDir(root, '');
}

async function* walkDir(absDir, relDir) {
  const entries = await readdir(absDir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const segment = entry.name;
    const relPath = relDir === '' ? segment : `${relDir}/${segment}`;
    const absPath = join(absDir, segment);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (SKIPPED_DIRS.has(segment)) continue;
      yield { relPath, absPath, segment, isDir: true };
      yield* walkDir(absPath, relPath);
    } else if (entry.isFile()) {
      if (relPath === SKIPPED_FILE) continue;
      yield { relPath, absPath, segment, isDir: false };
    }
  }
}

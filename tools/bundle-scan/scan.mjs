// Quét bản build production của client (P1-50; NT1-40, NT1-46). Đọc mọi file dưới dist theo byte, trừ thư mục con
// `e2e/` (bản build dev của Playwright, playwright.config.ts, A-176). Phát hiện:
// - `debug-global`: file chứa chuỗi `__DW_DEBUG__` (NT1-40: bản `pnpm build` không có biến debug của D-18).
// - `debug-chunk`: file có tên chứa `dw-debug` (chunk của import động trong nhánh `import.meta.env.DEV` của
//   game/index.ts; bản production loại bỏ nhánh này nên không sinh chunk đó).
// - `source-map`, `inline-source-map`: file `.map` hoặc `sourceMappingURL=data:` (source map mang nguyên mã nguồn và
//   chú thích, kể cả tên biến debug ở dạng base64 mà phép tìm chuỗi không thấy).
// - `secret`: file chứa giá trị (ở một trong các dạng của `encodedForms`) của biến trong secrets.mjs (NT1-46).
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { encodedForms } from './secrets.mjs';

export const DEBUG_GLOBAL = '__DW_DEBUG__';
/** Thư mục con (cấp đầu) của dist không thuộc bản production. */
export const EXCLUDED_DIRS = ['e2e'];
const DEBUG_CHUNK_RE = /dw-debug/i;
const INLINE_SOURCE_MAP = Buffer.from('sourceMappingURL=data:', 'latin1');
const DEBUG_GLOBAL_BYTES = Buffer.from(DEBUG_GLOBAL, 'latin1');

/**
 * @typedef {{ kind: 'debug-global', file: string, count: number }
 *   | { kind: 'debug-chunk' | 'source-map' | 'inline-source-map', file: string }
 *   | { kind: 'secret', file: string, key: string, sources: string[] }} Finding
 * `file` là đường dẫn tương đối so với dist, phân cách bằng `/`.
 */

/** Đường dẫn tương đối (dấu `/`) của mọi file thường dưới `dist`, bỏ `EXCLUDED_DIRS` ở cấp đầu; sắp xếp tăng dần. */
export async function listDistFiles(dist) {
  /** @type {string[]} */
  const out = [];
  const walk = async (dir, rel) => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (rel === '' && EXCLUDED_DIRS.includes(entry.name)) continue;
        await walk(join(dir, entry.name), childRel);
      } else if (entry.isFile()) {
        out.push(childRel);
      }
    }
  };
  await walk(dist, '');
  return out.sort();
}

function countOccurrences(haystack, needle) {
  let count = 0;
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + needle.length)) count += 1;
  return count;
}

/** Các dạng byte cần tìm của mỗi secret (tính một lần). */
function secretNeedles(secrets) {
  return secrets.map((secret) => ({
    key: secret.key,
    sources: secret.sources,
    needles: encodedForms(secret.value).map((form) => Buffer.from(form, 'utf8')),
  }));
}

/**
 * Quét `dist`. `secrets` là danh sách của collectSecrets(); giá trị không xuất hiện trong kết quả trả về.
 * @param {{ dist: string, secrets?: import('./secrets.mjs').SecretValue[] }} options
 * @returns {Promise<{ files: string[], bytes: number, findings: Finding[] }>}
 */
export async function scanDist({ dist, secrets = [] }) {
  const files = await listDistFiles(dist);
  const needles = secretNeedles(secrets);
  /** @type {Finding[]} */
  const findings = [];
  let bytes = 0;
  for (const file of files) {
    const base = file.slice(file.lastIndexOf('/') + 1);
    if (DEBUG_CHUNK_RE.test(base)) findings.push({ kind: 'debug-chunk', file });
    if (base.toLowerCase().endsWith('.map')) findings.push({ kind: 'source-map', file });
    const content = await readFile(join(dist, file));
    bytes += content.length;
    const count = countOccurrences(content, DEBUG_GLOBAL_BYTES);
    if (count > 0) findings.push({ kind: 'debug-global', file, count });
    if (content.includes(INLINE_SOURCE_MAP)) findings.push({ kind: 'inline-source-map', file });
    for (const secret of needles) {
      if (secret.needles.some((needle) => content.includes(needle))) {
        findings.push({ kind: 'secret', file, key: secret.key, sources: [...secret.sources] });
      }
    }
  }
  return { files, bytes, findings };
}

/** Một dòng mô tả phát hiện (không bao giờ chứa giá trị secret). `distLabel` là tiền tố hiển thị của dist. */
export function formatFinding(finding, distLabel) {
  const where = `${distLabel}/${finding.file}`;
  switch (finding.kind) {
    case 'debug-global':
      return `${where}: chứa chuỗi ${DEBUG_GLOBAL} (${finding.count} lần) — NT1-40, D-18`;
    case 'debug-chunk':
      return `${where}: chunk debug của dev (import động trong nhánh import.meta.env.DEV) — NT1-40`;
    case 'source-map':
      return `${where}: file source map trong bản production — NT1-40`;
    case 'inline-source-map':
      return `${where}: có source map nhúng (sourceMappingURL=data:) — NT1-40`;
    case 'secret':
      return `${where}: chứa giá trị của ${finding.key} (nguồn: ${finding.sources.join(', ')}) — NT1-46`;
    default:
      return `${where}: phát hiện không rõ loại`;
  }
}

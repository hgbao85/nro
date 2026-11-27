// Tạo apps/server/.env từ apps/server/.env.example (D-03, D-33; ARCHITECTURE.md mục 15, AR-19).
// - .env đã có thì giữ nguyên tuyệt đối (không đọc lại để sửa, không ghi đè).
// - Dòng `SEED_ADMIN_PASSWORD=` / `SEED_BOT_PASSWORD=` để trống trong file mẫu được điền chuỗi ngẫu nhiên
//   (crypto.randomBytes 24 byte, base64url); file mẫu thiếu hẳn khoá thì thêm vào cuối. Dòng khác giữ nguyên.
import { randomBytes } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { BootstrapError } from './errors.mjs';

export const SEED_SECRET_KEYS = ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'];
export const SECRET_BYTES = 24;
const MAX_SECRET_ATTEMPTS = 20;

/**
 * Sinh một secret ngẫu nhiên; `isAcceptable` trả false thì sinh lại (dùng để tránh chuỗi ngẫu nhiên vô tình
 * chứa từ cấm của docs/LEGAL.md, vì máy quét bản quyền cũng quét file .env trong cây làm việc).
 * @param {(secret: string) => boolean} [isAcceptable]
 */
export function generateSecret(isAcceptable = () => true) {
  for (let attempt = 0; attempt < MAX_SECRET_ATTEMPTS; attempt += 1) {
    const secret = randomBytes(SECRET_BYTES).toString('base64url');
    if (isAcceptable(secret)) return secret;
  }
  throw new Error(`Không sinh được secret hợp lệ sau ${MAX_SECRET_ATTEMPTS} lần.`);
}

/**
 * Điền secret vào các khoá SEED_* để trống của nội dung file mẫu.
 * @param {string} exampleText
 * @param {() => string} makeSecret
 * @returns {{ text: string, generated: string[] }}
 */
export function fillSeedSecrets(exampleText, makeSecret) {
  let text = exampleText;
  const generated = [];
  const eol = exampleText.includes('\r\n') ? '\r\n' : '\n';
  for (const key of SEED_SECRET_KEYS) {
    const emptyLine = new RegExp(
      `^([ \\t]*(?:export[ \\t]+)?)${key}[ \\t]*=[ \\t]*(?:""|'')?[ \\t]*(#.*?)?(\\r?)$`,
      'gm',
    );
    const anyLine = new RegExp(`^[ \\t]*(?:export[ \\t]+)?${key}[ \\t]*=`, 'm');
    if (emptyLine.test(text)) {
      emptyLine.lastIndex = 0;
      text = text.replace(emptyLine, (_match, lead, comment, cr) => {
        return `${lead}${key}=${makeSecret()}${comment ? ` ${comment}` : ''}${cr}`;
      });
      generated.push(key);
    } else if (!anyLine.test(text)) {
      const sep = text === '' || text.endsWith('\n') ? '' : eol;
      text = `${text}${sep}${key}=${makeSecret()}${eol}`;
      generated.push(key);
    }
  }
  return { text, generated };
}

/**
 * @param {{ examplePath: string, envPath: string, makeSecret: () => string }} options
 * @returns {Promise<{ status: 'kept' } | { status: 'created', generated: string[] }>}
 */
export async function ensureEnvFile({ examplePath, envPath, makeSecret }) {
  if (await exists(envPath)) return { status: 'kept' };
  let example;
  try {
    example = await readFile(examplePath, 'utf8');
  } catch {
    throw new BootstrapError(
      'Không tìm thấy apps/server/.env.example để tạo apps/server/.env.',
      'File mẫu nằm trong git: lấy lại bằng git (git checkout -- apps/server/.env.example) hoặc clone lại repo.',
    );
  }
  const { text, generated } = fillSeedSecrets(example, makeSecret);
  try {
    // `wx`: không bao giờ ghi đè, kể cả khi có tiến trình khác vừa tạo .env.
    await writeFile(envPath, text, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    if (isErrno(error, 'EEXIST')) return { status: 'kept' };
    throw error;
  }
  return { status: 'created', generated };
}

/**
 * Đọc file .env kiểu dotenv: `KEY=VALUE`, bỏ dòng trống/chú thích, hỗ trợ `export`, dấu nháy và chú thích cuối dòng.
 * @param {string} text
 * @returns {Map<string, string>}
 */
export function parseEnvText(text) {
  const vars = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(raw);
    if (!match) continue;
    const key = match[1] ?? '';
    const rest = (match[2] ?? '').trim();
    const quote = rest[0];
    let value;
    if ((quote === '"' || quote === "'") && rest.indexOf(quote, 1) > 0) {
      value = rest.slice(1, rest.indexOf(quote, 1));
      if (quote === '"') value = value.replace(/\\n/g, '\n');
    } else {
      value = rest.replace(/\s+#.*$/, '').trim();
    }
    vars.set(key, value);
  }
  return vars;
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (isErrno(error, 'ENOENT')) return false;
    throw error;
  }
}

function isErrno(error, code) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

// Chuẩn bị apps/server/.env cho `pnpm bootstrap` (D-03, D-33; ARCHITECTURE.md mục 15, AR-19; QA-P1-06).
// - Chưa có .env: tạo từ apps/server/.env.example (không bao giờ ghi đè: cờ `wx`), điền secret ngẫu nhiên cho
//   SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD.
// - Đã có .env: không đổi giá trị nào đã có. Chỉ điền hai khoá SEED_* đang trống (`KEY=`, `KEY=""`, chỉ có khoảng
//   trắng hoặc chú thích) hoặc thiếu hẳn (thêm một dòng vào cuối). Mọi byte khác giữ nguyên (chú thích, thứ tự,
//   CRLF/LF, dấu nháy, BOM); không có gì để điền thì không ghi file.
// - Khoá đã đặt (khác rỗng) ở biến môi trường của tiến trình (`skipKeys`) thì không điền: biến môi trường thắng .env
//   (process.loadEnvFile), nên giá trị điền vào file sẽ âm thầm đổi mật khẩu admin ở lần seed sau không có biến đó.
// "Trống" tính đúng như server đọc .env: util.parseEnv (cùng bộ đọc với process.loadEnvFile; khoá lặp lại thì dòng
// sau cùng thắng) rồi bỏ khoảng trắng hai đầu như load-config. Mỗi lần điền được kiểm lại bằng util.parseEnv: khoá
// khác đổi giá trị, hoặc khoá vừa điền không đọc ra đúng secret, thì không điền khoá đó (`missing`).
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { BootstrapError } from './errors.mjs';

export const SEED_SECRET_KEYS = ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'];
export const SECRET_BYTES = 24;
const MAX_SECRET_ATTEMPTS = 20;
// Đọc và ghi file theo latin1: mỗi byte là một ký tự, nên ghi lại đúng từng byte kể cả khi file không phải UTF-8 hợp
// lệ (ví dụ lưu bằng bảng mã ANSI). Tên khoá, `=` và secret đều là ASCII.
const BYTE_ENCODING = 'latin1';
const LEAD = '[ \\t]*(?:export[ \\t]+)?';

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
 * Điền secret vào các khoá SEED_* đang trống hoặc thiếu của nội dung một file .env.
 * @param {string} text
 * @param {() => string} makeSecret
 * @param {{ skipKeys?: readonly string[] }} [options]
 * @returns {{ text: string, generated: string[], missing: string[] }}
 */
export function fillSeedSecrets(text, makeSecret, { skipKeys = [] } = {}) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let current = text;
  const generated = [];
  const missing = [];
  for (const key of SEED_SECRET_KEYS) {
    if (skipKeys.includes(key) || !isBlank(parseEnv(current)[key])) continue;
    const secret = makeSecret();
    if (/[^\x20-\x7e]/.test(secret)) throw new Error('Secret phải là chuỗi ASCII in được.');
    const next = [replaceLastAssignment(current, key, secret), appendAssignment(current, key, secret, eol)].find(
      (candidate) => candidate !== null && onlyKeyChanged(current, candidate, key, secret),
    );
    if (next === undefined) {
      missing.push(key);
    } else {
      current = next;
      generated.push(key);
    }
  }
  return { text: current, generated, missing };
}

/**
 * @typedef {{ status: 'kept', missing?: string[] }
 *   | { status: 'created' | 'filled', generated: string[], missing?: string[] }
 *   | { status: 'unsupported-encoding' }
 *   | { status: 'write-failed', code: string, missing: string[] }} EnvFileResult
 * `missing`: khoá trống/thiếu mà không điền được an toàn; bootstrap in cảnh báo kèm tên khoá (không in giá trị).
 */

/**
 * @param {{ examplePath: string, envPath: string, makeSecret: () => string, skipKeys?: readonly string[] }} options
 * @returns {Promise<EnvFileResult>}
 */
export async function ensureEnvFile({ examplePath, envPath, makeSecret, skipKeys = [] }) {
  let bytes = await readIfExists(envPath);
  if (bytes === null) {
    const created = await createFromExample({ examplePath, envPath, makeSecret, skipKeys });
    if (created !== null) return created;
    bytes = await readFile(envPath); // tiến trình khác vừa tạo .env: xử lý như .env đã có
  }
  return fillExisting({ envPath, bytes, makeSecret, skipKeys });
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

async function createFromExample({ examplePath, envPath, makeSecret, skipKeys }) {
  let example;
  try {
    example = await readFile(examplePath);
  } catch {
    throw new BootstrapError(
      'Không tìm thấy apps/server/.env.example để tạo apps/server/.env.',
      'File mẫu nằm trong git: lấy lại bằng git (git checkout -- apps/server/.env.example) hoặc clone lại repo.',
    );
  }
  const { text, generated, missing } = fillSeedSecrets(example.toString(BYTE_ENCODING), makeSecret, { skipKeys });
  try {
    // `wx`: không bao giờ ghi đè, kể cả khi có tiến trình khác vừa tạo .env.
    await writeFile(envPath, Buffer.from(text, BYTE_ENCODING), { flag: 'wx' });
  } catch (error) {
    if (isErrno(error, 'EEXIST')) return null;
    throw error;
  }
  return withMissing({ status: 'created', generated }, missing);
}

async function fillExisting({ envPath, bytes, makeSecret, skipKeys }) {
  // Byte NUL: file UTF-16 (vd. chuyển hướng `>` của PowerShell 5.1). Thêm dòng ASCII vào sẽ làm hỏng file.
  if (bytes.includes(0)) return { status: 'unsupported-encoding' };
  const { text, generated, missing } = fillSeedSecrets(bytes.toString(BYTE_ENCODING), makeSecret, { skipKeys });
  if (generated.length === 0) return withMissing({ status: 'kept' }, missing);
  try {
    await writeFile(envPath, Buffer.from(text, BYTE_ENCODING));
  } catch (error) {
    const code = isErrnoLike(error) ? String(error.code) : 'UNKNOWN';
    return { status: 'write-failed', code, missing: [...generated, ...missing] };
  }
  return withMissing({ status: 'filled', generated }, missing);
}

/** Thay dòng gán sau cùng của khoá (dòng có hiệu lực) khi dòng đó trống; giữ phần thụt đầu, `export`, chú thích, CR. */
function replaceLastAssignment(text, key, secret) {
  let last = null;
  for (const match of text.matchAll(new RegExp(`^${LEAD}${key}[ \\t]*=.*$`, 'gm'))) last = match;
  if (last === null || last.index === undefined) return null;
  const blank = new RegExp(`^(${LEAD})${key}[ \\t]*=[ \\t]*(?:"[ \\t]*"|'[ \\t]*')?[ \\t]*(#.*)?$`).exec(last[0]);
  if (blank === null) return null;
  const lead = blank[1] ?? '';
  const comment = blank[2];
  const line = `${lead}${key}=${secret}${comment === undefined ? '' : ` ${comment}`}`;
  return `${text.slice(0, last.index)}${line}${text.slice(last.index + last[0].length)}`;
}

/** Thêm `KEY=secret` vào cuối (dòng sau cùng thắng), dùng cùng kiểu xuống dòng với file. */
function appendAssignment(text, key, secret, eol) {
  const separator = text === '' || text.endsWith('\n') ? '' : eol;
  return `${text}${separator}${key}=${secret}${eol}`;
}

/** Sau khi điền: khoá vừa điền đọc ra đúng secret, mọi khoá khác giữ nguyên giá trị (theo util.parseEnv). */
function onlyKeyChanged(before, after, key, secret) {
  const old = parseEnv(before);
  const next = parseEnv(after);
  if (next[key] !== secret) return false;
  const names = new Set([...Object.keys(old), ...Object.keys(next)]);
  names.delete(key);
  return [...names].every((name) => old[name] === next[name]);
}

function isBlank(value) {
  return value === undefined || value.trim() === '';
}

function withMissing(result, missing) {
  return missing.length > 0 ? { ...result, missing } : result;
}

async function readIfExists(path) {
  try {
    return await readFile(path);
  } catch (error) {
    if (isErrno(error, 'ENOENT')) return null;
    throw error;
  }
}

function isErrnoLike(error) {
  return typeof error === 'object' && error !== null && 'code' in error;
}

function isErrno(error, code) {
  return isErrnoLike(error) && error.code === code;
}

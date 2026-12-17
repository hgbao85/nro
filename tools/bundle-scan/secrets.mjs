// Giá trị secret phải vắng mặt trong bundle client (NT1-46; PROTOCOL.md mục 11): JWT_ACCESS_SECRET,
// REFRESH_TOKEN_SECRET, SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD. Lấy MỌI giá trị có thể có hiệu lực, không chỉ giá trị
// server đang dùng: biến môi trường của tiến trình (thắng .env), apps/server/.env, apps/server/.env.example và mặc định
// dev trong apps/server/src/infra/config/dev-defaults.ts (server dùng khi hai chỗ đầu đều trống). Đọc như server:
// util.parseEnv (cùng bộ đọc với process.loadEnvFile) rồi bỏ khoảng trắng hai đầu; giá trị rỗng bỏ qua (load-config coi
// như chưa đặt). Giá trị chỉ nằm trong bộ nhớ của tiến trình quét: không in, không ghi log, không ghi vào báo cáo; mọi
// chỗ khác chỉ thấy tên biến và nguồn.
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export const SECRET_KEYS = ['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_SECRET', 'SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'];

/** Nhãn nguồn của biến môi trường của tiến trình quét. */
export const PROCESS_ENV_SOURCE = 'env của tiến trình';

/** Hằng mặc định dev trong dev-defaults.ts → biến môi trường tương ứng. */
const DEV_DEFAULT_KEYS = new Map([
  ['DEV_JWT_ACCESS_SECRET', 'JWT_ACCESS_SECRET'],
  ['DEV_REFRESH_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'],
]);
const DEV_DEFAULT_RE = /export const (DEV_[A-Z_]+)\s*=\s*(['"])((?:\\.|(?!\2)[^\\\r\n])*)\2/g;

/**
 * @typedef {{ path: string, label: string }} SourceFile
 * @typedef {{ key: string, sources: string[], value: string }} SecretValue  `value` không bao giờ rời tiến trình quét.
 * @typedef {{ secrets: SecretValue[], read: string[], missing: string[] }} SecretSet
 */

/** Đọc một file .env như server; `null` khi không có file. BOM UTF-8 ở đầu file bị bỏ. */
export function readEnvFile(path) {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  return parseEnv(text);
}

/** Hằng `DEV_JWT_ACCESS_SECRET`, `DEV_REFRESH_TOKEN_SECRET` của dev-defaults.ts theo tên biến; `null` khi không có file. */
export function readDevDefaults(path) {
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  /** @type {Record<string, string>} */
  const out = {};
  for (const match of text.matchAll(DEV_DEFAULT_RE)) {
    const key = DEV_DEFAULT_KEYS.get(match[1] ?? '');
    if (key !== undefined) out[key] = (match[3] ?? '').replace(/\\(.)/g, '$1');
  }
  return out;
}

/**
 * Gom giá trị của `SECRET_KEYS` từ env của tiến trình, các file .env và file mặc định dev. Cùng biến, cùng giá trị ở
 * nhiều nguồn gộp thành một mục kèm danh sách nguồn.
 * @param {{ env?: Record<string, string | undefined>, envFiles?: SourceFile[], defaultsFile?: SourceFile }} options
 * @returns {SecretSet}
 */
export function collectSecrets({ env = process.env, envFiles = [], defaultsFile } = {}) {
  /** @type {Map<string, SecretValue>} */
  const byKeyValue = new Map();
  const read = [PROCESS_ENV_SOURCE];
  const missing = [];
  const add = (key, source, raw) => {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (value === '') return;
    const id = `${key}\u0000${value}`;
    const entry = byKeyValue.get(id);
    if (entry === undefined) byKeyValue.set(id, { key, sources: [source], value });
    else if (!entry.sources.includes(source)) entry.sources.push(source);
  };
  const addAll = (source, values) => {
    if (values === null) {
      missing.push(source.label);
      return;
    }
    read.push(source.label);
    for (const key of SECRET_KEYS) add(key, source.label, values[key]);
  };
  for (const key of SECRET_KEYS) add(key, PROCESS_ENV_SOURCE, env[key]);
  for (const file of envFiles) addAll(file, readEnvFile(file.path));
  if (defaultsFile !== undefined) addAll(defaultsFile, readDevDefaults(defaultsFile.path));
  return { secrets: [...byKeyValue.values()], read, missing };
}

/** Thoát ký tự ngoài ASCII in được thành `\uXXXX` (cách esbuild ghi chuỗi khi `charset` mặc định là ascii). */
function asciiEscape(text) {
  return text.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

/**
 * Các dạng một giá trị có thể nằm trong bundle: nguyên văn, chuỗi JSON (`define` của Vite), JSON với ký tự ngoài ASCII
 * thoát `\uXXXX`, literal nháy đơn và template literal của JS, và dạng mã hoá URL.
 * @param {string} value
 */
export function encodedForms(value) {
  const json = JSON.stringify(value).slice(1, -1);
  const forms = new Set([
    value,
    json,
    asciiEscape(json),
    value.replace(/[\\']/g, (c) => `\\${c}`),
    value.replace(/[\\`]|\$\{/g, (c) => `\\${c}`),
    encodeURIComponent(value),
  ]);
  return [...forms].filter((form) => form.length > 0);
}

/** Tóm tắt không chứa giá trị: mỗi biến có những nguồn nào đặt giá trị (để in và ghi báo cáo). */
export function describeSecrets(set) {
  return SECRET_KEYS.map((key) => ({
    key,
    sources: set.secrets.filter((s) => s.key === key).flatMap((s) => s.sources),
  }));
}

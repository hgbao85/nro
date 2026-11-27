// Đọc nội dung một file thành văn bản để quét.
// - File văn bản: UTF-8 (bỏ BOM), UTF-16 có BOM, hoặc UTF-16 không BOM (đoán theo vị trí byte 0, sniffUtf16).
// - File nhị phân (đuôi ảnh/âm thanh/font... hoặc có byte 0 trong 8 KB đầu): lấy các đoạn chữ dài ≥ 4 ký tự theo
//   UTF-8 và UTF-16 LE/BE (binary-runs.mjs; font, ID3, metadata có dấu) và quét riêng từng đoạn.
// - pnpm-lock.yaml: xoá giá trị `integrity:` (hash base64 ngẫu nhiên dễ trùng chuỗi con vô tình) trước khi
//   quét; tên package, phiên bản, specifier vẫn được quét.

import { binaryRuns, sniffUtf16 } from './binary-runs.mjs';

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.bmp',
  '.ico',
  '.icns',
  '.psd',
  '.aseprite',
  '.ase',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.mp3',
  '.ogg',
  '.oga',
  '.wav',
  '.flac',
  '.m4a',
  '.mp4',
  '.webm',
  '.zip',
  '.gz',
  '.tgz',
  '.7z',
  '.rar',
  '.pdf',
  '.wasm',
  '.node',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.dump',
]);
const SNIFF_BYTES = 8192;
const LOCK_FILE = 'pnpm-lock.yaml';

/**
 * @typedef {{ kind: 'text', text: string } | { kind: 'binary', runs: { offset: number, text: string }[] }} FileContent
 */

/**
 * @param {Buffer} buffer
 * @param {string} relPath đường dẫn tương đối, dùng dấu `/`
 * @returns {FileContent}
 */
export function decodeFile(buffer, relPath) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return { kind: 'text', text: buffer.subarray(2).toString('utf16le') };
  if (buffer[0] === 0xfe && buffer[1] === 0xff) return { kind: 'text', text: swapBytes(buffer.subarray(2)) };
  if (hasBinaryExtension(relPath)) return { kind: 'binary', runs: binaryRuns(buffer) };
  const sample = buffer.subarray(0, SNIFF_BYTES);
  if (sample.includes(0)) {
    const utf16 = sniffUtf16(sample);
    if (utf16 === 'le') return { kind: 'text', text: buffer.toString('utf16le') };
    if (utf16 === 'be') return { kind: 'text', text: swapBytes(buffer) };
    return { kind: 'binary', runs: binaryRuns(buffer) };
  }
  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (baseOf(relPath) === LOCK_FILE) text = stripLockIntegrity(text);
  return { kind: 'text', text };
}

/**
 * Xoá giá trị hash của khoá `integrity` (giữ nguyên số dòng).
 * @param {string} text
 */
export function stripLockIntegrity(text) {
  return text.replace(/(integrity:\s*)[^\s,}]+/g, '$1');
}

function hasBinaryExtension(relPath) {
  const base = baseOf(relPath);
  const dot = base.lastIndexOf('.');
  return dot > 0 && BINARY_EXTENSIONS.has(base.slice(dot).toLowerCase());
}

function swapBytes(buffer) {
  const copy = Buffer.from(buffer.subarray(0, buffer.length - (buffer.length % 2)));
  copy.swap16();
  return copy.toString('utf16le');
}

function baseOf(relPath) {
  return relPath.slice(relPath.lastIndexOf('/') + 1);
}

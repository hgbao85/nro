// Lấy các đoạn chữ từ file nhị phân để quét (giống lệnh `strings`, nhưng hiểu cả UTF-8 và UTF-16):
// - UTF-8: chuỗi byte hợp lệ, gồm cả chữ có dấu tiếng Việt trong metadata (PNG iTXt, XMP, ID3v2.4...);
// - UTF-16 LE và BE, ở cả vị trí byte chẵn và lẻ: bảng tên của font, ID3 (MP3), tài nguyên Windows...
// Chỉ nhận ký tự "chữ Latin": ASCII in được, tab/xuống dòng, chữ hệ Latin (kể cả có dấu), dấu kết hợp, khoảng trắng,
// gạch nối và ký tự định dạng vô hình (máy quét bỏ chúng khi chuẩn hoá). Từ cấm sau chuẩn hoá chỉ gồm a–z, 0–9
// (LEGAL.md mục 2, 5) nên ký tự hệ chữ khác chỉ cắt đoạn; nhờ vậy byte ngẫu nhiên đọc theo UTF-16 không sinh rác.

export const MIN_RUN = 4;

/** @typedef {{ offset: number, end: number, text: string }} Run */

const EXTRA_TEXT_CHAR = /[\p{Script=Latin}\p{M}\p{Zs}\p{Pd}\p{Cf}]/u;

/**
 * @param {number} cp code point
 * @returns {boolean}
 */
export function isTextCodePoint(cp) {
  if (cp === 0x09 || cp === 0x0a || cp === 0x0d) return true;
  if (cp >= 0x20 && cp <= 0x7e) return true;
  if (cp < 0xa0 || (cp >= 0xd800 && cp <= 0xdfff) || cp === 0xfffd) return false;
  return EXTRA_TEXT_CHAR.test(String.fromCodePoint(cp));
}

/**
 * Gom các ký tự liên tiếp thành đoạn; `next(i)` trả `{ cp, size }` của ký tự bắt đầu ở byte i, hoặc null nếu không
 * giải mã được (khi đó nhảy `fallbackStep` byte).
 * @param {Buffer} buffer
 * @param {number} from
 * @param {(i: number) => ({ cp: number, size: number } | null)} next
 * @param {number} fallbackStep
 * @returns {Run[]}
 */
function collectRuns(buffer, from, next, fallbackStep) {
  const runs = [];
  let start = -1;
  let text = '';
  let count = 0;
  let end = 0;
  const flush = () => {
    if (start >= 0 && count >= MIN_RUN) runs.push({ offset: start, end, text });
    start = -1;
    text = '';
    count = 0;
  };
  for (let i = from; i < buffer.length;) {
    const ch = next(i);
    if (ch === null || !isTextCodePoint(ch.cp)) {
      flush();
      i += ch === null ? fallbackStep : ch.size;
      continue;
    }
    if (start < 0) start = i;
    text += String.fromCodePoint(ch.cp);
    count += 1;
    i += ch.size;
    end = i;
  }
  flush();
  return runs;
}

/**
 * Giải mã một ký tự UTF-8 hợp lệ (không nhận dạng dài thừa, surrogate, > U+10FFFF).
 * @param {Buffer} b
 * @param {number} i
 */
function utf8At(b, i) {
  const b0 = b[i] ?? 0;
  if (b0 < 0x80) return { cp: b0, size: 1 };
  const size = b0 >= 0xc2 && b0 <= 0xdf ? 2 : b0 >= 0xe0 && b0 <= 0xef ? 3 : b0 >= 0xf0 && b0 <= 0xf4 ? 4 : 0;
  if (size === 0 || i + size > b.length) return null;
  let cp = b0 & (size === 2 ? 0x1f : size === 3 ? 0x0f : 0x07);
  for (let k = 1; k < size; k += 1) {
    const bk = b[i + k] ?? 0;
    if ((bk & 0xc0) !== 0x80) return null;
    cp = (cp << 6) | (bk & 0x3f);
  }
  const min = size === 2 ? 0x80 : size === 3 ? 0x800 : 0x10000;
  if (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return null;
  return { cp, size };
}

/**
 * @param {Buffer} b
 * @param {boolean} littleEndian
 */
function utf16Reader(b, littleEndian) {
  const unitAt = (i) => (littleEndian ? (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8) : ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0));
  return (i) => {
    if (i + 2 > b.length) return null;
    const unit = unitAt(i);
    if (unit < 0xd800 || unit > 0xdfff) return { cp: unit, size: 2 };
    if (unit > 0xdbff || i + 4 > b.length) return null;
    const low = unitAt(i + 2);
    if (low < 0xdc00 || low > 0xdfff) return null;
    return { cp: 0x10000 + ((unit - 0xd800) << 10) + (low - 0xdc00), size: 4 };
  };
}

/**
 * Mọi đoạn chữ của một file nhị phân, sắp theo vị trí byte.
 * @param {Buffer} buffer
 * @returns {{ offset: number, text: string }[]}
 */
export function binaryRuns(buffer) {
  const runs = collectRuns(buffer, 0, (i) => utf8At(buffer, i), 1);
  for (const littleEndian of [true, false]) {
    const read = utf16Reader(buffer, littleEndian);
    for (const from of [0, 1]) runs.push(...collectRuns(buffer, from, read, 2));
  }
  runs.sort((a, b) => a.offset - b.offset || b.end - a.end);
  return dropShiftedCopies(runs).map(({ offset, text }) => ({ offset, text }));
}

/**
 * Chữ ASCII UTF-16 đọc lệch 1 byte theo chiều ngược lại cho ra cùng đoạn chữ (thiếu 1 ký tự đầu hoặc cuối). Bỏ đoạn
 * nằm chồng lên một đoạn đã giữ và là chuỗi con của nó, để mỗi chỗ chỉ báo một lần.
 * @param {Run[]} sorted theo offset tăng dần
 * @returns {Run[]}
 */
function dropShiftedCopies(sorted) {
  /** @type {Run[]} */
  const kept = [];
  /** @type {Run[]} */
  let active = [];
  for (const run of sorted) {
    active = active.filter((k) => k.end > run.offset);
    if (active.some((k) => k.text.includes(run.text))) continue;
    kept.push(run);
    active.push(run);
  }
  return kept;
}

/**
 * File không có BOM nhưng là văn bản UTF-16? Đoán theo vị trí byte 0 (chữ ASCII trong UTF-16 LE có byte cao, ở vị trí
 * lẻ, bằng 0; BE ngược lại) rồi xác nhận: ≥ 90 % ký tự của mẫu là ký tự chữ (isTextCodePoint). Dữ liệu nhị phân trông
 * giống UTF-16 (mảng số 16 bit) vì vậy vẫn đi đường binaryRuns, không mất đoạn chữ UTF-8 bên trong.
 * @param {Buffer} sample
 * @returns {'le' | 'be' | null}
 */
export function sniffUtf16(sample) {
  const pairs = Math.floor(sample.length / 2);
  if (pairs < 2) return null;
  let evenZeros = 0;
  let oddZeros = 0;
  for (let i = 0; i + 1 < sample.length; i += 2) {
    if (sample[i] === 0) evenZeros += 1;
    if (sample[i + 1] === 0) oddZeros += 1;
  }
  const looksLike = (high, low) => high >= pairs * 0.3 && low <= pairs * 0.02;
  const candidate = looksLike(oddZeros, evenZeros) ? 'le' : looksLike(evenZeros, oddZeros) ? 'be' : null;
  if (candidate === null) return null;
  const read = utf16Reader(sample, candidate === 'le');
  let chars = 0;
  let textChars = 0;
  for (let i = 0; i + 1 < sample.length;) {
    const ch = read(i);
    chars += 1;
    if (ch !== null && isTextCodePoint(ch.cp)) textChars += 1;
    i += ch === null ? 2 : ch.size;
  }
  return textChars >= chars * 0.9 ? candidate : null;
}

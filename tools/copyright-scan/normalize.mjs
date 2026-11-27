// Chuẩn hoá văn bản cho máy quét bản quyền (D-22).
// Danh sách A: đúng cách so khớp ở docs/LEGAL.md mục 2 — NFD, bỏ dấu (đ/Đ thành d), chữ thường,
// bỏ gạch ngang, gạch dưới, dấu chấm và mọi khoảng trắng (kể cả xuống dòng), rồi so chuỗi con.
// Danh sách B: tách từ trên văn bản thô (ranh giới từ + tách camelCase), docs/LEGAL.md mục 3 và 5.

const COMBINING_MARK = /\p{M}/u;

// Ký tự ngăn cách bị bỏ. Ngoài `-`, `_`, `.` và khoảng trắng của LEGAL.md mục 2, máy quét bỏ thêm mọi
// dấu gạch Unicode (\p{Pd}) và ký tự định dạng vô hình (\p{Cf}: zero-width, BOM) để không lách được
// bằng ký tự ẩn. Đây là tập lớn hơn quy tắc gốc nên chỉ làm máy quét chặt hơn.
const SEPARATOR = /[\p{Pd}_.\s\p{Cf}]/u;

/**
 * Chuẩn hoá cả văn bản theo Danh sách A, giữ bảng ánh xạ từng ký tự đã chuẩn hoá về số dòng gốc.
 * @param {string} text
 * @returns {{ text: string, lines: number[] }} `lines[i]` là dòng (từ 1) của ký tự thứ i trong `text`.
 */
export function normalizeWithLines(text) {
  let out = '';
  const lines = [];
  let line = 1;
  for (const ch of text.normalize('NFD')) {
    if (ch === '\n') {
      line += 1;
      continue;
    }
    if (SEPARATOR.test(ch) || COMBINING_MARK.test(ch)) continue;
    const lowered = ch === 'đ' || ch === 'Đ' ? 'd' : ch.toLowerCase();
    // toLowerCase có thể sinh dấu kết hợp (ví dụ chữ I có chấm), nên tách và bỏ dấu thêm một lần.
    for (const part of lowered.normalize('NFD')) {
      if (COMBINING_MARK.test(part) || SEPARATOR.test(part)) continue;
      out += part;
      lines.push(line);
    }
  }
  return { text: out, lines };
}

/**
 * Chuẩn hoá một chuỗi ngắn (từ cấm, tên file) theo Danh sách A.
 * @param {string} text
 * @returns {string}
 */
export function normalizeText(text) {
  return normalizeWithLines(text).text;
}

/**
 * Tách một dòng văn bản thô thành các từ: ngắt ở mọi ký tự không phải chữ/số, ở ranh giới camelCase
 * (`aB`, `ABc`) và ở chỗ chữ gặp số. Trả về từ ở dạng chữ thường.
 * @param {string} line
 * @returns {string[]}
 */
export function splitWords(line) {
  const spaced = line
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .replace(/(\p{L})(\p{N})/gu, '$1 $2')
    .replace(/(\p{N})(\p{L})/gu, '$1 $2');
  return spaced
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0)
    .map((word) => word.toLowerCase());
}

/**
 * Che từ cấm khi in kết quả để log không chép lại từ đó: giữ chữ đầu và chữ cuối.
 * @param {string} term từ đã chuẩn hoá
 * @returns {string}
 */
export function maskTerm(term) {
  if (term.length <= 2) return '*'.repeat(term.length);
  return `${term[0]}${'*'.repeat(term.length - 2)}${term[term.length - 1]}`;
}

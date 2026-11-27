// So khớp từ cấm trên một văn bản hoặc một tên file/thư mục.
// Danh sách A: chuỗi con trên toàn văn đã chuẩn hoá (khớp có thể vắt qua nhiều dòng; báo dòng bắt đầu).
// Danh sách B: so nguyên từ trên văn bản thô; chỉ được phép trong đường dẫn repo dạng `D:\<từ>`.
import { normalizeText, normalizeWithLines, splitWords } from './normalize.mjs';

/** @typedef {import('./legal-terms.mjs').Term} Term */
/** @typedef {{ line: number, term: Term }} TextHit */

/**
 * @param {string} text
 * @param {Term[]} listA
 * @returns {TextHit[]}
 */
export function findListAHits(text, listA) {
  const { text: flat, lines } = normalizeWithLines(text);
  /** @type {TextHit[]} */
  const hits = [];
  for (const term of listA) {
    const seenLines = new Set();
    let from = 0;
    for (;;) {
      const at = flat.indexOf(term.normalized, from);
      if (at < 0) break;
      const line = lines[at] ?? 1;
      if (!seenLines.has(line)) {
        seenLines.add(line);
        hits.push({ line, term });
      }
      from = at + 1;
    }
  }
  return hits;
}

/**
 * @param {string} text
 * @param {Term[]} listB
 * @returns {TextHit[]}
 */
export function findListBHits(text, listB) {
  /** @type {TextHit[]} */
  const hits = [];
  const rows = text.split('\n');
  for (const term of listB) {
    const allowed = allowedPathPattern(term.normalized);
    rows.forEach((row, index) => {
      if (splitWords(row.replace(allowed, ' ')).includes(term.normalized)) hits.push({ line: index + 1, term });
    });
  }
  return hits;
}

/**
 * Mọi kết quả trên một văn bản, sắp theo dòng.
 * @param {string} text
 * @param {{ listA: Term[], listB: Term[] }} terms
 * @returns {TextHit[]}
 */
export function findTextHits(text, terms) {
  return [...findListAHits(text, terms.listA), ...findListBHits(text, terms.listB)].sort(
    (a, b) => a.line - b.line || a.term.list.localeCompare(b.term.list) || a.term.ordinal - b.term.ordinal,
  );
}

/**
 * Kiểm một thành phần đường dẫn (tên file hoặc tên thư mục, không gồm dấu `/`).
 * @param {string} segment
 * @param {{ listA: Term[], listB: Term[] }} terms
 * @returns {Term[]}
 */
export function findSegmentHits(segment, terms) {
  const flat = normalizeText(segment);
  const words = splitWords(segment);
  return [
    ...terms.listA.filter((term) => flat.includes(term.normalized)),
    ...terms.listB.filter((term) => words.includes(term.normalized)),
  ];
}

/**
 * Dạng đường dẫn repo được phép (LEGAL.md mục 3): ổ đĩa + `:` + `\`, `\\` (chuỗi JSON đã escape) hoặc `/`,
 * rồi đúng từ đó và không có chữ/số liền sau.
 */
function allowedPathPattern(word) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`[A-Za-z]:(?:\\\\{1,2}|/)${escaped}(?![\\p{L}\\p{N}])`, 'giu');
}

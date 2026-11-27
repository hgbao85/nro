// Đọc danh sách từ cấm CHỈ từ các ô bảng của docs/LEGAL.md (D-22, LEGAL.md mục 5):
// Danh sách A = cột "Từ cấm" của bảng ở mục 2; Danh sách B = cột "Từ" của bảng ở mục 3.
// Mỗi từ nằm trong một cặp dấu backtick. Danh sách đọc ra trông sai thì dừng hẳn, không quét.
import { readFile } from 'node:fs/promises';
import { normalizeText } from './normalize.mjs';

const MIN_TERM_LENGTH = 3;

export class TermsError extends Error {}

/**
 * @typedef {{ list: 'A' | 'B', ordinal: number, normalized: string }} Term
 * `ordinal` là thứ tự (từ 1) của từ trong bảng LEGAL.md, dùng khi báo kết quả.
 */

/**
 * @param {string} markdown nội dung docs/LEGAL.md
 * @returns {{ listA: Term[], listB: Term[] }}
 */
export function parseLegalTerms(markdown) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const listA = buildList('A', readColumnTerms(lines, 2, 'Từ cấm'));
  const listB = buildList('B', readColumnTerms(lines, 3, 'Từ'));
  for (const term of listB) {
    if (!/^[a-z0-9]+$/.test(term.normalized)) {
      throw new TermsError(`Từ hạn chế thứ ${term.ordinal} ở LEGAL.md mục 3 phải chỉ gồm chữ và số.`);
    }
  }
  return { listA: dedupe(listA), listB: dedupe(listB) };
}

/**
 * @param {string} legalPath đường dẫn tới docs/LEGAL.md
 */
export async function loadLegalTerms(legalPath) {
  let markdown;
  try {
    markdown = await readFile(legalPath, 'utf8');
  } catch {
    throw new TermsError(`Không đọc được ${legalPath}.`);
  }
  return parseLegalTerms(markdown);
}

/** Lấy mọi từ trong backtick ở một cột của bảng đầu tiên trong mục `## <section>.` */
function readColumnTerms(lines, section, header) {
  const body = sectionBody(lines, section);
  const rows = body.filter((line) => line.trim().startsWith('|'));
  if (rows.length < 3) throw new TermsError(`LEGAL.md mục ${section}: không thấy bảng từ.`);
  const headers = splitRow(rows[0] ?? '');
  const column = headers.findIndex((cell) => cell.normalize('NFC') === header.normalize('NFC'));
  if (column < 0) throw new TermsError(`LEGAL.md mục ${section}: bảng không có cột "${header}".`);
  if (!/^\|?\s*:?-{3,}/.test((rows[1] ?? '').trim())) {
    throw new TermsError(`LEGAL.md mục ${section}: dòng thứ hai của bảng không phải dòng phân cách.`);
  }
  const terms = [];
  for (const [index, row] of rows.slice(2).entries()) {
    const cell = splitRow(row)[column] ?? '';
    const found = [...cell.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? '');
    if (found.length === 0) {
      throw new TermsError(`LEGAL.md mục ${section}: dòng ${index + 1} của bảng không có từ nào trong backtick.`);
    }
    terms.push(...found);
  }
  return terms;
}

function sectionBody(lines, section) {
  const start = lines.findIndex((line) => new RegExp(`^##\\s+${section}\\.\\s`).test(line));
  if (start < 0) throw new TermsError(`LEGAL.md không có mục "## ${section}.".`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##\s/.test(line));
  return end < 0 ? rest : rest.slice(0, end);
}

/** Tách một dòng bảng Markdown thành các ô (hỗ trợ `\|` trong ô). */
function splitRow(row) {
  const trimmed = row.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

/** @returns {Term[]} */
function buildList(list, rawTerms) {
  if (rawTerms.length === 0) throw new TermsError(`Danh sách ${list} trong LEGAL.md rỗng.`);
  return rawTerms.map((raw, index) => {
    const normalized = normalizeText(raw);
    if (normalized.length < MIN_TERM_LENGTH) {
      throw new TermsError(
        `Từ thứ ${index + 1} của Danh sách ${list} chỉ còn ${normalized.length} ký tự sau chuẩn hoá ` +
          `(tối thiểu ${MIN_TERM_LENGTH}); bảng LEGAL.md có thể đã đổi định dạng.`,
      );
    }
    if (!/^[\p{L}\p{N}]+$/u.test(normalized)) {
      throw new TermsError(`Từ thứ ${index + 1} của Danh sách ${list} chứa ký tự lạ sau chuẩn hoá.`);
    }
    return { list, ordinal: index + 1, normalized };
  });
}

/** Các cách viết khác nhau của cùng một từ (có dấu cách, gạch nối...) chuẩn hoá ra một chuỗi: giữ lần đầu. */
function dedupe(terms) {
  const seen = new Set();
  return terms.filter((term) => {
    if (seen.has(term.normalized)) return false;
    seen.add(term.normalized);
    return true;
  });
}

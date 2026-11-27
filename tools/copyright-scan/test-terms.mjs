// Dữ liệu dùng chung cho test của máy quét. Từ cấm chỉ có ở dạng base64 và được giải mã lúc chạy test,
// nên chữ rõ không bao giờ nằm trong mã nguồn (D-22).

/** Một từ thuộc Danh sách A (LEGAL.md mục 2), dài 7 ký tự. */
export const LIST_A_WORD = decode('a2FrYXJvdA==');
/** Một từ thuộc Danh sách A có chữ "d", dùng cho ca bỏ dấu tiếng Việt và đ → d. */
export const LIST_A_WORD_WITH_D = decode('eGF5ZGE=');
/** Từ hạn chế của Danh sách B (LEGAL.md mục 3). */
export const LIST_B_WORD = decode('bnJv');

/** @returns {{ listA: import('./legal-terms.mjs').Term[], listB: import('./legal-terms.mjs').Term[] }} */
export function sampleTerms() {
  return {
    listA: [
      { list: 'A', ordinal: 1, normalized: LIST_A_WORD },
      { list: 'A', ordinal: 2, normalized: LIST_A_WORD_WITH_D },
    ],
    listB: [{ list: 'B', ordinal: 1, normalized: LIST_B_WORD }],
  };
}

/** Viết hoa chữ cái đầu. */
export function capitalize(word) {
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

function decode(base64) {
  return Buffer.from(base64, 'base64').toString('utf8');
}

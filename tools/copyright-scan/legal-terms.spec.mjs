import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TermsError, loadLegalTerms, parseLegalTerms } from './legal-terms.mjs';

const REAL_LEGAL = fileURLToPath(new URL('../../docs/LEGAL.md', import.meta.url));

/** LEGAL.md giả với từ bịa (không phải từ cấm thật). */
function fakeLegal({
  listA = ['`zorblax`, `quin tar`, `Đơn-Vị`', '`quintar`, `plimbo`'],
  listB = ['`qqx` (viết tắt)'],
} = {}) {
  return [
    '# Tiêu đề',
    '',
    '## 1. Nguyên tắc',
    '',
    '| Cột | Từ cấm |',
    '|---|---|',
    '| bảng ở mục 1 bị bỏ qua | `abcdefg` |',
    '',
    '## 2. Danh sách A',
    '',
    'Mô tả có `backtick` ngoài bảng thì không tính.',
    '',
    '| Nhóm | Từ cấm |',
    '|---|---|',
    ...listA.map((cell, index) => `| Nhóm ${index + 1} | ${cell} |`),
    '',
    '## 3. Danh sách B',
    '',
    '| Từ | Quy tắc |',
    '|---|---|',
    ...listB.map((cell) => `| ${cell} | Chỉ được trong \`D:\\thư-mục\` và \`@scope/*\` |`),
    '',
    '## 4. Khác',
    '',
    '| Từ | Quy tắc |',
    '|---|---|',
    '| `khongtinh` | mục 4 không được đọc |',
  ].join('\n');
}

describe('parseLegalTerms', () => {
  it('chỉ đọc cột "Từ cấm" của mục 2 và cột "Từ" của mục 3', () => {
    const { listA, listB } = parseLegalTerms(fakeLegal());
    expect(listA.map((term) => term.normalized)).toEqual(['zorblax', 'quintar', 'donvi', 'plimbo']);
    expect(listB.map((term) => term.normalized)).toEqual(['qqx']);
  });

  it('gộp các cách viết chuẩn hoá ra cùng một từ, giữ thứ tự lần đầu', () => {
    const { listA } = parseLegalTerms(fakeLegal());
    const quintar = listA.find((term) => term.normalized === 'quintar');
    expect(quintar?.ordinal).toBe(2);
    expect(listA.find((term) => term.normalized === 'plimbo')?.ordinal).toBe(5);
  });

  it('đọc được file có CRLF', () => {
    const { listA } = parseLegalTerms(fakeLegal().replace(/\n/g, '\r\n'));
    expect(listA).toHaveLength(4);
  });

  it('dừng khi có từ ngắn hơn 3 ký tự sau chuẩn hoá', () => {
    expect(() => parseLegalTerms(fakeLegal({ listA: ['`zorblax`, `a-b`'] }))).toThrow(TermsError);
  });

  it('dừng khi một dòng bảng không có từ nào trong backtick', () => {
    expect(() => parseLegalTerms(fakeLegal({ listA: ['`zorblax`', 'không có backtick'] }))).toThrow(TermsError);
  });

  it('dừng khi thiếu mục 3 hoặc thiếu bảng', () => {
    const withoutB = fakeLegal().replace('## 3. Danh sách B', '## 9. Mục khác');
    expect(() => parseLegalTerms(withoutB)).toThrow(/mục "## 3\."/);
    const noTable = fakeLegal()
      .replace(/^\| Nhóm .*$/gm, '')
      .replace('| Nhóm | Từ cấm |', '');
    expect(() => parseLegalTerms(noTable)).toThrow(TermsError);
  });

  it('dừng khi bảng đổi tên cột', () => {
    expect(() => parseLegalTerms(fakeLegal().replace('| Nhóm | Từ cấm |', '| Nhóm | Danh sách |'))).toThrow(
      /không có cột "Từ cấm"/,
    );
  });

  it('dừng khi từ hạn chế có khoảng trắng hoặc ký tự lạ', () => {
    expect(() => parseLegalTerms(fakeLegal({ listB: ['`ab/cd`'] }))).toThrow(TermsError);
  });
});

describe('docs/LEGAL.md thật', () => {
  it('đọc được hai danh sách với định dạng hợp lý', async () => {
    const { listA, listB } = await loadLegalTerms(REAL_LEGAL);
    expect(listA.length).toBeGreaterThanOrEqual(10);
    expect(listB).toHaveLength(1);
    for (const term of [...listA, ...listB]) {
      expect(term.normalized).toMatch(/^[a-z0-9]{3,}$/);
    }
  });

  it('báo lỗi rõ khi không có file', async () => {
    await expect(loadLegalTerms(`${REAL_LEGAL}.missing`)).rejects.toThrow(TermsError);
  });
});

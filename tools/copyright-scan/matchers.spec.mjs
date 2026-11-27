import { describe, expect, it } from 'vitest';
import { findListAHits, findListBHits, findSegmentHits, findTextHits } from './matchers.mjs';
import { LIST_A_WORD, LIST_A_WORD_WITH_D, LIST_B_WORD, capitalize, sampleTerms } from './test-terms.mjs';

const terms = sampleTerms();
const lineOf = (hits) => hits.map((hit) => hit.line);

/** Viết hoa xen kẽ từng chữ: aBcDe. */
function alternateCase(word) {
  return [...word].map((ch, index) => (index % 2 === 1 ? ch.toUpperCase() : ch)).join('');
}

describe('Danh sách A: chuỗi con sau chuẩn hoá', () => {
  it('bắt từ nằm giữa một định danh', () => {
    expect(lineOf(findListAHits(`const x = 1;\nconst my${capitalize(LIST_A_WORD)}Value = 2;`, terms.listA))).toEqual([
      2,
    ]);
  });

  it('bắt từ bị chèn gạch ngang, gạch dưới, dấu chấm, khoảng trắng', () => {
    for (const separator of ['-', '_', '.', ' ', ' - ', '\t']) {
      const spread = [...LIST_A_WORD].join(separator);
      expect(findListAHits(`x ${spread} y`, terms.listA), separator).toHaveLength(1);
    }
  });

  it('bắt từ vắt qua nhiều dòng và báo dòng bắt đầu', () => {
    const head = LIST_A_WORD.slice(0, 3);
    const tail = LIST_A_WORD.slice(3);
    const text = `dòng một\ndòng hai\nabc ${head}\n   ${tail} def\n`;
    expect(lineOf(findListAHits(text, terms.listA))).toEqual([3]);
  });

  it('bắt camelCase, chữ hoa xen kẽ và chữ hoa toàn bộ', () => {
    expect(findListAHits(`let ${alternateCase(LIST_A_WORD)} = 0`, terms.listA)).toHaveLength(1);
    expect(findListAHits(`X_${LIST_A_WORD.toUpperCase()}_Y`, terms.listA)).toHaveLength(1);
  });

  it('bắt dạng có dấu tiếng Việt và chữ Đ', () => {
    const accented = [...LIST_A_WORD_WITH_D]
      .map((ch) => (ch === 'd' ? 'Đ' : ch === 'a' ? 'â' : ch))
      .join(' ')
      .normalize('NFC');
    expect(accented).not.toContain(LIST_A_WORD_WITH_D);
    expect(lineOf(findListAHits(`\n${accented}`, terms.listA))).toEqual([2]);
  });

  it('không bắt khi từ bị ngắt bởi ký tự không phải ký tự ngăn cách', () => {
    expect(findListAHits([...LIST_A_WORD].join('/'), terms.listA)).toEqual([]);
    expect(findListAHits([...LIST_A_WORD].join(','), terms.listA)).toEqual([]);
  });

  it('mỗi dòng chỉ báo một lần cho một từ', () => {
    expect(findListAHits(`${LIST_A_WORD} ${LIST_A_WORD}\n${LIST_A_WORD}`, terms.listA)).toHaveLength(2);
  });
});

describe('Danh sách B: ranh giới từ trên văn bản thô', () => {
  it('bắt từ đứng riêng, camelCase, PascalCase, chữ hoa', () => {
    expect(findListBHits(`dùng ${LIST_B_WORD} ở đây`, terms.listB)).toHaveLength(1);
    expect(findListBHits(`const my${capitalize(LIST_B_WORD)}Config = 1`, terms.listB)).toHaveLength(1);
    expect(findListBHits(`${LIST_B_WORD.toUpperCase()}_PATH=1`, terms.listB)).toHaveLength(1);
    expect(findListBHits(`"@${LIST_B_WORD}/server"`, terms.listB)).toHaveLength(1);
    expect(findListBHits(`${LIST_B_WORD}2`, terms.listB)).toHaveLength(1);
  });

  it('không bắt khi chỉ là một phần của từ dài hơn', () => {
    expect(findListBHits(`en${LIST_B_WORD}ll`, terms.listB)).toEqual([]);
    expect(findListBHits(`${LIST_B_WORD}x`, terms.listB)).toEqual([]);
  });

  it('cho phép đúng đường dẫn repo dạng ổ đĩa', () => {
    expect(findListBHits(`cd D:\\${LIST_B_WORD}\\docs`, terms.listB)).toEqual([]);
    expect(findListBHits(`"cwd": "D:\\\\${LIST_B_WORD}"`, terms.listB)).toEqual([]);
    expect(findListBHits(`node D:/${LIST_B_WORD}/tools/x.mjs`, terms.listB)).toEqual([]);
    expect(findListBHits(`d:\\${LIST_B_WORD}`, terms.listB)).toEqual([]);
  });

  it('vẫn bắt khi từ không nằm ngay sau ổ đĩa hoặc nằm ngoài đường dẫn trên cùng dòng', () => {
    expect(lineOf(findListBHits(`a\nE:\\other\\${LIST_B_WORD}`, terms.listB))).toEqual([2]);
    expect(findListBHits(`D:\\${LIST_B_WORD} và ${LIST_B_WORD}`, terms.listB)).toHaveLength(1);
  });
});

describe('findTextHits và findSegmentHits', () => {
  it('gộp kết quả hai danh sách, sắp theo dòng', () => {
    const hits = findTextHits(`${LIST_B_WORD}\nsạch\n${LIST_A_WORD}`, terms);
    expect(hits.map((hit) => [hit.line, hit.term.list])).toEqual([
      [1, 'B'],
      [3, 'A'],
    ]);
  });

  it('kiểm tên file và tên thư mục', () => {
    expect(findSegmentHits(`my-${LIST_A_WORD}.ts`, terms)).toHaveLength(1);
    expect(findSegmentHits(`${capitalize(LIST_A_WORD)}Scene.ts`, terms)).toHaveLength(1);
    expect(findSegmentHits(`${LIST_B_WORD}-logo.png`, terms)).toHaveLength(1);
    expect(findSegmentHits('world-scene.ts', terms)).toEqual([]);
  });
});

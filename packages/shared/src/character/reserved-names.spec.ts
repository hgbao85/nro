import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHARACTER_NAME_REGEX, toCharacterName } from './name-rules';
import { foldForReservedCheck, isReservedName, LIST_A_CELLS } from './reserved-names';

// docs/LEGAL.md tính từ package: ../../docs/LEGAL.md (file test nằm ở packages/shared/src/character/).
const LEGAL_PATH = fileURLToPath(new URL('../../../../docs/LEGAL.md', import.meta.url));

/** Các ô của bảng Danh sách A (LEGAL.md mục 2), đọc đúng như máy quét bản quyền: mọi đoạn `…` trong dòng bảng. */
function readListACells(): string[] {
  const legal = readFileSync(LEGAL_PATH, 'utf8').replace(/\r\n/g, '\n');
  const section = legal.split('\n## 2.')[1]?.split('\n## 3.')[0];
  if (section === undefined) throw new Error('Không tìm thấy mục 2 của LEGAL.md');
  const rows = section.split('\n').filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l));
  return rows.flatMap((r) => [...r.matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? ''));
}

describe('Danh sách A mã hoá base64 khớp LEGAL.md mục 2', () => {
  const docCells = readListACells();

  it('đọc được bảng', () => {
    expect(docCells.length).toBeGreaterThan(0);
  });

  it('thiếu 0, thừa 0 (so nguyên văn từng ô)', () => {
    const missing = docCells.filter((c) => !LIST_A_CELLS.includes(c));
    const extra = LIST_A_CELLS.filter((c) => !docCells.includes(c));
    expect(missing).toHaveLength(0);
    expect(extra).toHaveLength(0);
    expect(LIST_A_CELLS).toHaveLength(docCells.length);
  });

  it('thiếu 0, thừa 0 sau khi gấp theo cách so của LEGAL.md', () => {
    const fold = (xs: readonly string[]): string[] => [...new Set(xs.map(foldForReservedCheck))].sort();
    expect(fold(LIST_A_CELLS)).toEqual(fold(docCells));
  });
});

describe('foldForReservedCheck', () => {
  it('NFD, bỏ dấu, đ → d, chữ thường, bỏ - _ . và khoảng trắng', () => {
    expect(foldForReservedCheck('Àd-m_i.n \t')).toBe('admin');
    expect(foldForReservedCheck('Đường_Đi')).toBe('duongdi');
    expect(foldForReservedCheck('LÂM\nPHONG')).toBe('lamphong');
  });
});

describe('lớp 1: tên dành riêng', () => {
  it.each(['admin', 'administrator', 'gm', 'gamemaster', 'mod', 'moderator', 'system', 'server', 'support'])(
    '%s',
    (n) => {
      expect(isReservedName(n)).toBe(true);
    },
  );

  it.each(['dragonworld', 'npc', 'null', 'undefined', 'bot1', 'bot001', 'bot_42'])('%s', (n) => {
    expect(isReservedName(n)).toBe(true);
  });

  it.each(['admin2', 'botanist', 'bot', 'xadmin', 'lâm_phong', 'mây_bạc'])('không cấm: %s', (n) => {
    expect(isReservedName(n)).toBe(false);
  });
});

describe('lớp 2: chuỗi con Danh sách A', () => {
  const terms = [...new Set(LIST_A_CELLS.map(foldForReservedCheck))];

  /** Dựng tên mẫu lúc chạy (tiền tố, hậu tố, đổi hoa thường, chèn '_'); chỉ giữ mẫu 3–16 ký tự thuộc bộ chữ. */
  const samplesFor = (t: string): string[] => {
    const mid = Math.floor(t.length / 2);
    const upper = t.toUpperCase();
    return [
      `x${t}`,
      `${t}9`,
      `Lâm_${t}`,
      `${upper.slice(0, 1)}${t.slice(1)}_Bạc`,
      `${t.slice(0, mid)}_${t.slice(mid)}`,
      `Z${upper}`,
    ].filter((s) => CHARACTER_NAME_REGEX.test(s));
  };

  it('mỗi từ có ít nhất một tên mẫu hợp lệ về bộ chữ', () => {
    for (const t of terms) expect(samplesFor(t).length).toBeGreaterThan(0);
  });

  it('mọi tên mẫu chứa từ cấm → NAME_RESERVED', () => {
    let checked = 0;
    for (const t of terms) {
      for (const s of samplesFor(t)) {
        expect(isReservedName(s.toLowerCase())).toBe(true);
        expect(toCharacterName(s)).toEqual({ ok: false, code: 'NAME_RESERVED' });
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(terms.length * 2);
  });
});

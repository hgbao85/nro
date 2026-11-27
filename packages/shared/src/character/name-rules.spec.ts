import { describe, expect, it } from 'vitest';
import { CHARACTER_NAME_MAX_LEN, CHARACTER_NAME_MIN_LEN } from '../constants/auth';
import { CHARACTER_NAME_REGEX, toCharacterName } from './name-rules';

const accepted = (raw: string, name: string, nameNormalized: string): void => {
  expect(toCharacterName(raw)).toEqual({ ok: true, value: { name, nameNormalized } });
};
const rejected = (raw: string, code: 'NAME_INVALID' | 'NAME_RESERVED'): void => {
  expect(toCharacterName(raw)).toEqual({ ok: false, code });
};

describe('toCharacterName — tên hợp lệ', () => {
  it.each<[string, string, string]>([
    ['Lâm_Phong', 'Lâm_Phong', 'lâm_phong'],
    ['Mây_Bạc', 'Mây_Bạc', 'mây_bạc'],
    ['ĐỨC_ANH', 'ĐỨC_ANH', 'đức_anh'],
    ['Nguyễn_Thị_Ửng', 'Nguyễn_Thị_Ửng', 'nguyễn_thị_ửng'],
    ['Hero_007', 'Hero_007', 'hero_007'],
    ['abc', 'abc', 'abc'], // 3 code point
    ['123', '123', '123'],
    ['Ơn_Ưu_Ĩa_Ũa_Ăn', 'Ơn_Ưu_Ĩa_Ũa_Ăn', 'ơn_ưu_ĩa_ũa_ăn'],
  ])('%s', (raw, name, nameNormalized) => {
    accepted(raw, name, nameNormalized);
  });

  it('NFD được đưa về NFC trước khi kiểm', () => {
    const nfd = 'Lâm_Phong'.normalize('NFD');
    expect(nfd.length).toBeGreaterThan('Lâm_Phong'.length);
    accepted(nfd, 'Lâm_Phong', 'lâm_phong');
  });

  it('trim khoảng trắng hai đầu (kể cả tab, xuống dòng)', () => {
    accepted('  Mây_Bạc  ', 'Mây_Bạc', 'mây_bạc');
    accepted('\tMây_Bạc\n', 'Mây_Bạc', 'mây_bạc');
  });

  it('độ dài đếm theo code point: 16 chữ có dấu vẫn nhận', () => {
    const sixteen = 'Ằ'.repeat(16);
    expect(sixteen.normalize('NFD').length).toBe(48);
    accepted(sixteen.normalize('NFD'), sixteen, 'ằ'.repeat(16));
  });

  it('giới hạn regex khớp CHARACTER_NAME_MIN_LEN..MAX_LEN', () => {
    expect(CHARACTER_NAME_REGEX.source).toContain(`{${CHARACTER_NAME_MIN_LEN},${CHARACTER_NAME_MAX_LEN}}`);
    expect(CHARACTER_NAME_REGEX.flags).toContain('u');
  });
});

describe('toCharacterName — độ dài 2/3/16/17', () => {
  it.each<[number, boolean]>([
    [2, false],
    [3, true],
    [16, true],
    [17, false],
  ])('%i ký tự → hợp lệ = %s', (len, ok) => {
    expect(toCharacterName('a'.repeat(len)).ok).toBe(ok);
    expect(toCharacterName('ệ'.repeat(len)).ok).toBe(ok);
  });

  it('chuỗi rỗng hoặc chỉ khoảng trắng', () => {
    rejected('', 'NAME_INVALID');
    rejected('     ', 'NAME_INVALID');
  });
});

describe('toCharacterName — NAME_INVALID', () => {
  it.each<[string, string]>([
    ['khoảng trắng giữa tên', 'Mây Bạc'],
    ['tab giữa tên', 'Mây\tBạc'],
    ['gạch ngang', 'Mây-Bạc'],
    ['dấu chấm', 'Mây.Bạc'],
    ['Cyrillic', 'Пётр_Ivan'],
    ['Hy Lạp', 'Αλέξης'],
    ['chữ toàn khổ', 'Ｈｅｒｏ'],
    ['Latin có dấu ngoài tiếng Việt (ä)', 'Jäger'],
    ['Latin có dấu ngoài tiếng Việt (ñ)', 'Peña'],
    ['số mũ ²', 'Hero²'],
    ['số La Mã Ⅻ', 'Ⅻ_Hero'],
    ['chữ số Ả Rập-Ấn', 'Hero٣'],
    ['emoji', 'Hero😀'],
    ['zero-width space', 'He​ro'],
    ['dấu kết hợp lẻ không ghép được', 'Hex́ro'],
    ['ký tự điều khiển', 'Hero\u0000'],
  ])('%s', (_label, raw) => {
    rejected(raw, 'NAME_INVALID');
  });
});

describe('toCharacterName — NAME_RESERVED lớp 1 (khớp nguyên tên sau khi gấp)', () => {
  it.each(['Admin', 'ADMINISTRATOR', 'G_M', 'Mod', 'Àdmin', 'Ad_min', 'a_d_m_i_n', 'NULL', 'Undefined', 'npc'])(
    '%s',
    (raw) => {
      rejected(raw, 'NAME_RESERVED');
    },
  );

  it.each(['Bot001', 'bot42', 'BOT_9', 'Dragon_World', 'ĐragonWorld', 'Game_Master', 'Support', 'Server', 'System'])(
    '%s',
    (raw) => {
      rejected(raw, 'NAME_RESERVED');
    },
  );

  it.each(['Admin2', 'Botanist', 'Bot', 'Modern', 'Systemic', 'Gm_Lâm'])(
    'không cấm vì không khớp nguyên tên: %s',
    (raw) => {
      expect(toCharacterName(raw).ok).toBe(true);
    },
  );
});

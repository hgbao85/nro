// Nơi DUY NHẤT chuẩn hoá và kiểm tên nhân vật (D-15, D-42, DATABASE.md mục 11.5, A-126);
// form tạo nhân vật (client) và POST /api/characters (server) cùng gọi.
import type { CharacterNameErrorCode } from '../protocol/codes';
import { isReservedName } from './reserved-names';

// Bộ chữ (D-15): chữ Latin, chữ có dấu tiếng Việt dạng NFC (Latin-1: À Á Â Ã È É Ê Ì Í Ò Ó Ô Õ Ù Ú Ý và chữ thường;
// Ă ă Đ đ Ĩ ĩ Ũ ũ Ơ ơ Ư ư; khối U+1EA0–U+1EF9), chữ số ASCII và '_'. Cờ u: {3,16} đếm code point
// (= CHARACTER_NAME_MIN_LEN..CHARACTER_NAME_MAX_LEN của constants/auth.ts, test kiểm khớp).
// Không dùng \p{L}/\p{N}: chúng nhận mọi hệ chữ và số như '²', 'Ⅻ' (mở đường giả mạo tên dành riêng).
export const CHARACTER_NAME_REGEX = /^[A-Za-z0-9_ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯưẠ-ỹ]{3,16}$/u;

export type CharacterNameResult =
  { ok: true; value: { name: string; nameNormalized: string } } | { ok: false; code: CharacterNameErrorCode };

export function toCharacterName(raw: string): CharacterNameResult {
  const name = raw.normalize('NFC').trim(); // chuẩn hoá đúng một lần, chỉ ở đây
  if (!CHARACTER_NAME_REGEX.test(name)) return { ok: false, code: 'NAME_INVALID' };
  const nameNormalized = name.toLowerCase().normalize('NFC');
  // Kiểm lại độ dài và bộ chữ SAU lowercase để giá trị ghi vào VarChar(16) luôn hợp lệ.
  if (!CHARACTER_NAME_REGEX.test(nameNormalized)) return { ok: false, code: 'NAME_INVALID' };
  if (isReservedName(nameNormalized)) return { ok: false, code: 'NAME_RESERVED' };
  return { ok: true, value: { name, nameNormalized } };
}

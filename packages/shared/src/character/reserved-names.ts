// Tên nhân vật cấm 2 lớp (D-42, DATABASE.md mục 11.5); cả hai lớp → NAME_RESERVED.
import { decodeBase64Utf8 } from './base64-text';

/** Gấp chuỗi đúng như cách so của LEGAL.md mục 2: NFD, bỏ dấu (kể cả đ → d), chữ thường, bỏ '-', '_', '.' và khoảng trắng. */
export function foldForReservedCheck(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[-_.\s]/g, '');
}

// Lớp 1: tên dành riêng, so KHỚP NGUYÊN TÊN sau khi gấp.
export const RESERVED_EXACT: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'gm',
  'gamemaster',
  'mod',
  'moderator',
  'system',
  'server',
  'support',
  'dragonworld',
  'npc',
  'null',
  'undefined',
]);
export const RESERVED_BOT_REGEX = /^bot\d+$/; // 'bot' + ít nhất 1 chữ số (tài khoản bot seed, D-20)

// Lớp 2: Danh sách A của LEGAL.md mục 2, CHỈ giữ dạng base64 UTF-8 (LEGAL.md mục 5); mỗi phần tử = một ô của bảng.
// Đổi LEGAL.md thì cập nhật mảng này trong cùng commit; reserved-names.spec.ts kiểm khớp (thiếu 0, thừa 0).
const LIST_A_BASE64: readonly string[] = [
  'bmfhu41jIHLhu5NuZw==',
  'bmdvYyByb25n',
  'bmfhu41jIHLhu5NuZyBvbmxpbmU=',
  'ZHJhZ29uIGJhbGw=',
  'ZHJhZ29uYmFsbA==',
  'ZHJhZ29uLWJhbGw=',
  'bmFtZWM=',
  'bmFtZWs=',
  'bmFtZWtpYW4=',
  'eGF5ZGE=',
  'c2FpeWFu',
  'c3VwZXIgc2FpeWFu',
  'Z29rdQ==',
  'dmVnZXRh',
  'cGljY29sbw==',
  'ZnJpZXph',
  'a2FrYXJvdA==',
  'a2FtZQ==',
  'a2FtZWhhbWVoYQ==',
  'c2VuenU=',
  'a2Fpb2tlbg==',
  'dGjhuqduIGxvbmc=',
  'dGhhbiBsb25n',
  'c2hlbnJvbg==',
  'Y2Fwc3VsZSBjb3Jw',
  'c2NvdXRlcg==',
];

/** Các ô Danh sách A đã giải mã (nguyên văn như trong LEGAL.md), giải mã một lần khi nạp module. */
export const LIST_A_CELLS: readonly string[] = LIST_A_BASE64.map(decodeBase64Utf8);
const LIST_A_FOLDED: readonly string[] = [...new Set(LIST_A_CELLS.map(foldForReservedCheck))];

/** Nhận `nameNormalized` (lowercase NFC) hoặc chuỗi bất kỳ; gấp rồi so lớp 1 (nguyên tên) và lớp 2 (chuỗi con). */
export function isReservedName(nameNormalized: string): boolean {
  const folded = foldForReservedCheck(nameNormalized);
  return RESERVED_EXACT.has(folded) || RESERVED_BOT_REGEX.test(folded) || LIST_A_FOLDED.some((t) => folded.includes(t));
}

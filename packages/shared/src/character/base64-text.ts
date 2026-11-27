// Giải mã base64 (RFC 4648, bảng chữ chuẩn) thành chuỗi UTF-8, TS thuần: packages/shared không dùng API Node/DOM
// (atob, TextDecoder không có trong lib ES của package này).

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function decodeBase64Utf8(b64: string): string {
  const body = b64.replace(/=+$/, '');
  let acc = 0;
  let bits = 0;
  let percentEncoded = '';
  for (const ch of body) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new SyntaxError('Chuỗi base64 không hợp lệ');
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      percentEncoded += `%${((acc >> bits) & 0xff).toString(16).padStart(2, '0')}`;
      acc &= (1 << bits) - 1;
    }
  }
  return decodeURIComponent(percentEncoded); // ném URIError nếu byte không phải UTF-8 hợp lệ
}

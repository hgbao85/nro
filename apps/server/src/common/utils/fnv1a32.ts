// FNV-1a 32 bit trên các byte UTF-8 của chuỗi; kết quả không dấu 0..2^32−1. Dùng để rải slot autosave theo
// `characterId` (ARCHITECTURE.md mục 8.5, DATABASE.md mục 11.4): tất định, không phụ thuộc thứ tự vào game.
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const encoder = new TextEncoder();

export function fnv1a32(text: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (const byte of encoder.encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

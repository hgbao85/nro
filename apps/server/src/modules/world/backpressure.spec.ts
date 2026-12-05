import { describe, expect, it } from 'vitest';
import { writeBufferLength } from './backpressure';
import type { GameSocket } from './game-socket.types';

/** Socket giả chỉ có `conn`; engine.io giữ `writeBuffer` là thuộc tính private. */
function socketWith(conn: object): Pick<GameSocket, 'conn'> {
  const fake = { conn };
  return fake as unknown as Pick<GameSocket, 'conn'>;
}

describe('writeBufferLength (PROTOCOL.md mục 6.5)', () => {
  it('đọc độ dài mảng writeBuffer', () => {
    expect(writeBufferLength(socketWith({ writeBuffer: [1, 2, 3] }))).toBe(3);
    expect(writeBufferLength(socketWith({ writeBuffer: [] }))).toBe(0);
  });

  it('không có mảng → 0 (không chặn snapshot vì thiếu thông tin)', () => {
    expect(writeBufferLength(socketWith({}))).toBe(0);
    expect(writeBufferLength(socketWith({ writeBuffer: 'x' }))).toBe(0);
  });
});

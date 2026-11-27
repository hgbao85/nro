import { describe, expect, it } from 'vitest';
import { decodeFile, stripLockIntegrity } from './file-content.mjs';
import { findTextHits } from './matchers.mjs';
import { capitalize, LIST_A_WORD, LIST_A_WORD_WITH_D, sampleTerms } from './test-terms.mjs';

/** Số kết quả Danh sách A khi quét `buffer` như máy quét thật (văn bản hoặc từng đoạn của file nhị phân). */
function listAHitCount(buffer, relPath) {
  const content = decodeFile(buffer, relPath);
  const texts = content.kind === 'text' ? [content.text] : content.runs.map((run) => run.text);
  return texts.flatMap((text) => findTextHits(text, sampleTerms())).filter((hit) => hit.term.list === 'A').length;
}

const utf16be = (text) => Buffer.from(text, 'utf16le').swap16();

describe('decodeFile', () => {
  it('đọc UTF-8 và bỏ BOM', () => {
    const buffer = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('Xin chào\n', 'utf8')]);
    expect(decodeFile(buffer, 'a.md')).toEqual({ kind: 'text', text: 'Xin chào\n' });
  });

  it('đọc UTF-16 LE có BOM thành văn bản', () => {
    const buffer = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Đồng Cỏ', 'utf16le')]);
    expect(decodeFile(buffer, 'a.txt')).toEqual({ kind: 'text', text: 'Đồng Cỏ' });
  });

  it('đọc UTF-16 BE có BOM thành văn bản', () => {
    const le = Buffer.from('abc', 'utf16le');
    const be = Buffer.from(le).swap16();
    expect(decodeFile(Buffer.concat([Buffer.from([0xfe, 0xff]), be]), 'a.txt')).toEqual({ kind: 'text', text: 'abc' });
  });

  it('coi file có byte 0 là nhị phân và lấy các đoạn in được kèm vị trí byte', () => {
    const buffer = Buffer.concat([
      Buffer.from([0, 1, 2]),
      Buffer.from(`ab${LIST_A_WORD}`, 'latin1'),
      Buffer.from([0, 0xff]),
      Buffer.from('xyz', 'latin1'),
      Buffer.from([0]),
      Buffer.from('tail', 'latin1'),
    ]);
    const content = decodeFile(buffer, 'blob.bin');
    expect(content.kind).toBe('binary');
    expect(content.kind === 'binary' && content.runs).toEqual([
      { offset: 3, text: `ab${LIST_A_WORD}` },
      { offset: buffer.length - 4, text: 'tail' },
    ]);
  });

  it('coi đuôi ảnh/font/âm thanh là nhị phân dù không có byte 0', () => {
    expect(decodeFile(Buffer.from('plain words here'), 'images/x.PNG').kind).toBe('binary');
    expect(decodeFile(Buffer.from('plain words here'), 'fonts/x.woff2').kind).toBe('binary');
    expect(decodeFile(Buffer.from('plain words here'), 'notes/x.txt').kind).toBe('text');
  });

  it('xoá hash integrity trong pnpm-lock.yaml, giữ nguyên số dòng và tên package', () => {
    const lock = [
      'packages:',
      '  zod@3.25.76:',
      '    resolution: {integrity: sha512-AbC+/dEf==}',
      '  other@1.0.0:',
      '    resolution: {integrity: sha512-XyZ==, tarball: https://example.test/other.tgz}',
      '    integrity: sha1-Qwe+rty=',
    ].join('\n');
    const content = decodeFile(Buffer.from(lock), 'pnpm-lock.yaml');
    expect(content.kind).toBe('text');
    const text = content.kind === 'text' ? content.text : '';
    expect(text.split('\n')).toHaveLength(6);
    expect(text).toContain('zod@3.25.76');
    expect(text).toContain('resolution: {integrity: }');
    expect(text).toContain('{integrity: , tarball: https://example.test/other.tgz}');
    expect(text).not.toMatch(/sha512|sha1/);
  });

  it('font: tên UTF-16 BE trong bảng name (.ttf) bị bắt', () => {
    const buffer = Buffer.concat([
      Buffer.from([0, 1, 0, 0, 0x00, 0x0c, 0x80, 0x00]),
      utf16be(`Font ${capitalize(LIST_A_WORD)} Regular`),
      Buffer.from([0, 0, 0xff, 0x10]),
    ]);
    expect(listAHitCount(buffer, 'fonts/x.ttf')).toBe(1);
  });

  it('âm thanh: khung ID3 UTF-16 LE ở vị trí byte lẻ (.mp3) bị bắt', () => {
    const buffer = Buffer.concat([
      Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x23TIT2\x00\x00\x00\x15\x00\x00\x01', 'latin1'),
      Buffer.from(`${LIST_A_WORD} theme`, 'utf16le'),
      Buffer.from([0, 0, 0xff, 0xfb]),
    ]);
    expect(listAHitCount(buffer, 'audio/x.mp3')).toBe(1);
  });

  it('metadata UTF-8 có dấu tiếng Việt và đ trong file ảnh (.png) bị bắt', () => {
    const accented = LIST_A_WORD_WITH_D.replace('d', 'đ').replace('a', 'á');
    const buffer = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x20]),
      Buffer.from(`iTXt\0Title\0\0\0vi\0\0Tranh ${accented} ban đêm`, 'utf8'),
      Buffer.from([0x9a, 0xff, 0, 0]),
    ]);
    expect(listAHitCount(buffer, 'images/x.png')).toBe(1);
  });

  it('UTF-16 LE không BOM được đọc như văn bản (có số dòng)', () => {
    const buffer = Buffer.from(`dòng một\nđồng cỏ ${LIST_A_WORD}\n`, 'utf16le');
    const content = decodeFile(buffer, 'notes/x.txt');
    expect(content.kind).toBe('text');
    expect(content.kind === 'text' && findTextHits(content.text, sampleTerms()).map((h) => h.line)).toEqual([2]);
  });

  it('UTF-16 BE không BOM được đọc như văn bản', () => {
    const content = decodeFile(utf16be(`a b\n${LIST_A_WORD}`), 'notes/x.txt');
    expect(content).toEqual({ kind: 'text', text: `a b\n${LIST_A_WORD}` });
  });

  it('chuỗi UTF-16 chỉ báo một lần dù đọc lệch byte theo chiều ngược lại cũng ra chữ', () => {
    const buffer = Buffer.concat([
      Buffer.from([0xff, 0, 0]),
      Buffer.from(`zz ${LIST_A_WORD} zz`, 'utf16le'),
      Buffer.from([0, 0]),
    ]);
    const content = decodeFile(buffer, 'x.woff');
    expect(content.kind === 'binary' && content.runs.filter((run) => run.text.includes('zz'))).toHaveLength(1);
    expect(listAHitCount(buffer, 'x.woff')).toBe(1);
  });

  it('mảng số 16 bit không bị coi là văn bản UTF-16; chuỗi ASCII bên trong vẫn được quét', () => {
    const numbers = Buffer.from(Uint16Array.from({ length: 600 }, (_, i) => (i % 200) + 1).buffer);
    const buffer = Buffer.concat([numbers, Buffer.from(`\0name=${LIST_A_WORD}\0`, 'latin1'), numbers]);
    expect(decodeFile(buffer, 'data/blob').kind).toBe('binary');
    expect(listAHitCount(buffer, 'data/blob')).toBe(1);
  });

  it('chỉ xoá integrity ở file pnpm-lock.yaml', () => {
    const text = 'integrity: sha512-AbC==';
    expect(decodeFile(Buffer.from(text), 'notes.yaml')).toEqual({ kind: 'text', text });
    expect(stripLockIntegrity(text)).toBe('integrity: ');
  });
});

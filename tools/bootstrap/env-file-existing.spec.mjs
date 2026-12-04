// QA-P1-06: apps/server/.env đã có (vd. copy từ .env.example để đổi cổng) mà SEED_* trống hoặc thiếu thì bootstrap
// điền secret, không đổi giá trị nào đã có và giữ nguyên mọi byte khác.
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ensureEnvFile, fillSeedSecrets } from './env-file.mjs';

function counter() {
  let n = 0;
  return () => {
    n += 1;
    return `secret${n}`;
  };
}

let dir = '';
let envPath = '';
let examplePath = '';
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dw-bootstrap-existing-'));
  envPath = join(dir, '.env');
  examplePath = join(dir, '.env.example'); // cố ý không tạo: .env đã có thì không cần file mẫu
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const fill = (makeSecret = counter(), skipKeys = []) => ensureEnvFile({ examplePath, envPath, makeSecret, skipKeys });

describe('ensureEnvFile với .env đã có', () => {
  it('khoá có mặt nhưng trống: điền đúng dòng đó, mọi byte khác giữ nguyên', async () => {
    const lines = [
      '# Bản sao .env.example, đã đổi cổng',
      'PORT=13000',
      'CORS_ORIGINS="http://localhost:15173,http://127.0.0.1:15173"',
      "MAIL_FROM='Dragon World <no-reply@dragonworld.local>'",
      '  export SEED_ADMIN_PASSWORD=   # để bootstrap sinh',
      'SEED_BOT_PASSWORD=bot-own-password',
      'SEED_BOT_COUNT=20',
      '',
    ];
    writeFileSync(envPath, lines.join('\n'));
    expect(await fill()).toEqual({ status: 'filled', generated: ['SEED_ADMIN_PASSWORD'] });
    lines[4] = '  export SEED_ADMIN_PASSWORD=secret1 # để bootstrap sinh';
    expect(readFileSync(envPath, 'utf8')).toBe(lines.join('\n'));
  });

  it('khoá thiếu hẳn: thêm vào cuối, kể cả khi dòng cuối không có xuống dòng', async () => {
    writeFileSync(envPath, 'PORT=13000\n# dòng cuối');
    expect(await fill()).toEqual({ status: 'filled', generated: ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'] });
    expect(readFileSync(envPath, 'utf8')).toBe(
      'PORT=13000\n# dòng cuối\nSEED_ADMIN_PASSWORD=secret1\nSEED_BOT_PASSWORD=secret2\n',
    );
  });

  it('khoá đã có giá trị (kể cả trong nháy, có chú thích): không đổi gì, không ghi file', async () => {
    const own = "SEED_ADMIN_PASSWORD='admin pass' # tự đặt\nexport SEED_BOT_PASSWORD = bot-pass\n";
    writeFileSync(envPath, own);
    const before = statSync(envPath).mtimeMs;
    expect(await fill()).toEqual({ status: 'kept' });
    expect(readFileSync(envPath, 'utf8')).toBe(own);
    expect(statSync(envPath).mtimeMs).toBe(before);
  });

  it('file CRLF: giữ CRLF ở mọi dòng, dòng điền và dòng thêm cũng dùng CRLF', async () => {
    writeFileSync(envPath, '# cổng riêng\r\nPORT=13000\r\nSEED_ADMIN_PASSWORD=\r\nSEED_BOT_COUNT=5\r\n');
    expect(await fill()).toEqual({ status: 'filled', generated: ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'] });
    expect(readFileSync(envPath, 'utf8')).toBe(
      '# cổng riêng\r\nPORT=13000\r\nSEED_ADMIN_PASSWORD=secret1\r\nSEED_BOT_COUNT=5\r\nSEED_BOT_PASSWORD=secret2\r\n',
    );
  });

  it('giữ đúng từng byte: BOM UTF-8, byte không phải UTF-8 (lưu bằng bảng mã ANSI), nháy, export', async () => {
    const head = Buffer.concat([
      Buffer.from([0xef, 0xbb, 0xbf]),
      Buffer.from('# ghi ch'),
      Buffer.from([0xfa]), // "ú" ở bảng mã ANSI: không phải UTF-8 hợp lệ
      Buffer.from('\nexport A="x # y"\nSEED_ADMIN_PASSWORD=""'),
    ]);
    const tail = Buffer.from('\nSEED_BOT_PASSWORD=keep-me\n');
    writeFileSync(envPath, Buffer.concat([head, tail]));
    expect(await fill()).toEqual({ status: 'filled', generated: ['SEED_ADMIN_PASSWORD'] });
    const expected = Buffer.concat([head.subarray(0, head.length - 2), Buffer.from('secret1'), tail]);
    expect(readFileSync(envPath).equals(expected)).toBe(true);
  });

  it('chạy lại sau khi đã điền: giữ nguyên từng byte', async () => {
    writeFileSync(envPath, 'PORT=13000\nSEED_ADMIN_PASSWORD=\n');
    await fill();
    const first = readFileSync(envPath);
    expect(await fill()).toEqual({ status: 'kept' });
    expect(readFileSync(envPath).equals(first)).toBe(true);
  });

  it('khoá đặt ở biến môi trường của tiến trình (skipKeys): không điền vào file', async () => {
    writeFileSync(envPath, 'SEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=\n');
    expect(await fill(counter(), ['SEED_ADMIN_PASSWORD'])).toEqual({
      status: 'filled',
      generated: ['SEED_BOT_PASSWORD'],
    });
    expect(readFileSync(envPath, 'utf8')).toBe('SEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=secret1\n');
  });

  it('file UTF-16 (có byte NUL): không sửa file', async () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('SEED_ADMIN_PASSWORD=\r\n', 'utf16le')]);
    writeFileSync(envPath, utf16);
    expect(await fill()).toEqual({ status: 'unsupported-encoding' });
    expect(readFileSync(envPath).equals(utf16)).toBe(true);
  });

  // File chỉ đọc (Windows: thuộc tính read-only). Root trên Linux vẫn ghi được file 0o444 nên bỏ qua ở đó.
  it.skipIf(process.getuid?.() === 0)('không ghi được file: trả write-failed kèm mã lỗi, không ném lỗi', async () => {
    writeFileSync(envPath, 'PORT=13000\n');
    chmodSync(envPath, 0o444);
    try {
      const result = await fill();
      expect(result).toMatchObject({ status: 'write-failed', missing: ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'] });
      expect(result.status === 'write-failed' && result.code).toMatch(/^E[A-Z]+$/);
      expect(readFileSync(envPath, 'utf8')).toBe('PORT=13000\n');
    } finally {
      chmodSync(envPath, 0o644);
    }
  });
});

describe('fillSeedSecrets: "trống" tính đúng như server đọc .env (util.parseEnv rồi trim)', () => {
  it('khoá lặp lại: dòng sau cùng thắng', () => {
    const lastEmpty = fillSeedSecrets(
      'SEED_ADMIN_PASSWORD=mine\nSEED_ADMIN_PASSWORD=\nSEED_BOT_PASSWORD=b\n',
      counter(),
    );
    expect(lastEmpty.text).toBe('SEED_ADMIN_PASSWORD=mine\nSEED_ADMIN_PASSWORD=secret1\nSEED_BOT_PASSWORD=b\n');
    const lastSet = 'SEED_ADMIN_PASSWORD=\nSEED_ADMIN_PASSWORD=mine\nSEED_BOT_PASSWORD=b\n';
    expect(fillSeedSecrets(lastSet, counter())).toEqual({ text: lastSet, generated: [], missing: [] });
  });

  it('giá trị chỉ có khoảng trắng trong nháy coi như trống (load-config bỏ khoảng trắng hai đầu)', () => {
    const { text } = fillSeedSecrets('SEED_ADMIN_PASSWORD="  "\nSEED_BOT_PASSWORD=x-bot\n', counter());
    expect(text).toBe('SEED_ADMIN_PASSWORD=secret1\nSEED_BOT_PASSWORD=x-bot\n');
  });

  it('dòng KEY= nằm trong giá trị nhiều dòng của khoá khác: không đụng giá trị đó, thêm dòng mới', () => {
    const input = 'NOTE="dòng 1\nSEED_ADMIN_PASSWORD=\ndòng 3"\nSEED_BOT_PASSWORD=b\n';
    const { text, generated } = fillSeedSecrets(input, counter());
    expect(generated).toEqual(['SEED_ADMIN_PASSWORD']);
    expect(text).toBe(`${input}SEED_ADMIN_PASSWORD=secret1\n`);
    expect(parseEnv(text).NOTE).toBe(parseEnv(input).NOTE);
  });

  it('secret không đọc lại đúng được (vd. có #): không điền, báo missing', () => {
    const input = 'PORT=1\nSEED_ADMIN_PASSWORD=\n';
    expect(fillSeedSecrets(input, () => 'ab#cd')).toEqual({
      text: input,
      generated: [],
      missing: ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'],
    });
  });

  it('secret không phải ASCII in được: lỗi lập trình, ném lỗi', () => {
    expect(() => fillSeedSecrets('SEED_ADMIN_PASSWORD=\n', () => 'mật-khẩu')).toThrow(/ASCII/);
  });
});

// QA-P1-02: Vite đọc PORT/CLIENT_PORT cùng nguồn với server (ARCHITECTURE.md mục 15.1, 15.4).
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_CLIENT_PORT, DEFAULT_SERVER_PORT, readServerEnvFile, resolveDevServerPorts } from './dev-server-env';

describe('resolveDevServerPorts', () => {
  it('không có gì thì dùng mặc định dev 3000/5173', () => {
    expect(resolveDevServerPorts({}, {})).toEqual({ serverPort: 3000, clientPort: 5173 });
    expect(DEFAULT_SERVER_PORT).toBe(3000);
    expect(DEFAULT_CLIENT_PORT).toBe(5173);
  });

  it('lấy cổng trong apps/server/.env khi tiến trình không đặt', () => {
    expect(resolveDevServerPorts({}, { PORT: '13000', CLIENT_PORT: '15173' })).toEqual({
      serverPort: 13000,
      clientPort: 15173,
    });
  });

  it('env của tiến trình thắng file, từng biến riêng', () => {
    expect(resolveDevServerPorts({ PORT: '3001' }, { PORT: '13000', CLIENT_PORT: '15173' })).toEqual({
      serverPort: 3001,
      clientPort: 15173,
    });
  });

  it('biến rỗng trong tiến trình vẫn che file và nghĩa là mặc định (như process.loadEnvFile + loadConfig)', () => {
    expect(resolveDevServerPorts({ PORT: '', CLIENT_PORT: '  ' }, { PORT: '13000', CLIENT_PORT: '15173' })).toEqual({
      serverPort: 3000,
      clientPort: 5173,
    });
    expect(resolveDevServerPorts({}, { PORT: '' })).toEqual({ serverPort: 3000, clientPort: 5173 });
  });

  it('cắt khoảng trắng quanh giá trị', () => {
    expect(resolveDevServerPorts({ CLIENT_PORT: ' 5181 ' }, {}).clientPort).toBe(5181);
  });

  it.each(['abc', '0', '65536', '-1', '12.5', '1e4'])('cổng không hợp lệ "%s" → lỗi nêu tên biến', (bad) => {
    expect(() => resolveDevServerPorts({ PORT: bad }, {})).toThrow(/PORT=/);
    expect(() => resolveDevServerPorts({}, { CLIENT_PORT: bad })).toThrow(/CLIENT_PORT=/);
  });
});

describe('readServerEnvFile', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('file không tồn tại → {}', () => {
    dir = mkdtempSync(join(tmpdir(), 'dw-client-env-'));
    expect(readServerEnvFile(join(dir, '.env'))).toEqual({});
  });

  it('đọc .env theo cú pháp của Node (comment, nháy, CRLF) và không ghi vào process.env', () => {
    dir = mkdtempSync(join(tmpdir(), 'dw-client-env-'));
    const file = join(dir, '.env');
    writeFileSync(file, '# comment\r\nPORT=13000\r\nCLIENT_PORT="15173"\r\nDW_CLIENT_ENV_PROBE=1\r\n');
    const vars = readServerEnvFile(file);
    expect(vars.PORT).toBe('13000');
    expect(vars.CLIENT_PORT).toBe('15173');
    expect(process.env.DW_CLIENT_ENV_PROBE).toBeUndefined();
    expect(resolveDevServerPorts({}, vars)).toEqual({ serverPort: 13000, clientPort: 15173 });
  });
});

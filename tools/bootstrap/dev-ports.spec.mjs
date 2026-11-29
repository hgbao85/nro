// QA-P1-03: thông báo cuối của bootstrap in cổng thật (ARCHITECTURE.md mục 15.1).
import { describe, expect, it } from 'vitest';
import { DEFAULT_CLIENT_PORT, DEFAULT_SERVER_PORT, describeDevUrls } from './dev-ports.mjs';

const vars = (entries = {}) => new Map(Object.entries(entries));

describe('describeDevUrls', () => {
  it('không có biến → 3000/5173', () => {
    expect(DEFAULT_SERVER_PORT).toBe(3000);
    expect(DEFAULT_CLIENT_PORT).toBe(5173);
    expect(describeDevUrls({}, vars())).toEqual([
      'Xong. Chạy pnpm dev để bật server (http://localhost:3000) và client (http://localhost:5173).',
    ]);
  });

  it('lấy PORT/CLIENT_PORT trong apps/server/.env', () => {
    expect(describeDevUrls({}, vars({ PORT: '13000', CLIENT_PORT: '15173' }))).toEqual([
      'Xong. Chạy pnpm dev để bật server (http://localhost:13000) và client (http://localhost:15173).',
    ]);
  });

  it('env của tiến trình thắng file; biến rỗng trong tiến trình che file và nghĩa là mặc định', () => {
    expect(describeDevUrls({ CLIENT_PORT: '5181' }, vars({ PORT: '13000', CLIENT_PORT: '15173' }))).toEqual([
      'Xong. Chạy pnpm dev để bật server (http://localhost:13000) và client (http://localhost:5181).',
    ]);
    expect(describeDevUrls({ PORT: ' ' }, vars({ PORT: '13000' }))).toEqual([
      'Xong. Chạy pnpm dev để bật server (http://localhost:3000) và client (http://localhost:5173).',
    ]);
  });

  it('cổng không hợp lệ → không in URL sai, có cảnh báo nêu tên biến', () => {
    const lines = describeDevUrls({ PORT: 'abc' }, vars({ CLIENT_PORT: '70000' }));
    expect(lines[0]).toBe('Xong. Chạy pnpm dev để bật server và client.');
    expect(lines.slice(1).join('\n')).toMatch(/PORT="abc"/);
    expect(lines.slice(1).join('\n')).toMatch(/CLIENT_PORT="70000"/);
    expect(lines.join('\n')).not.toContain('http://');
  });
});

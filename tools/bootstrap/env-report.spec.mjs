import { describe, expect, it } from 'vitest';
import { describeEnvResult } from './env-report.mjs';

const BOTH = ['SEED_ADMIN_PASSWORD', 'SEED_BOT_PASSWORD'];

describe('describeEnvResult (log bước 1 của pnpm bootstrap)', () => {
  it('tạo mới, điền, giữ nguyên: mỗi trạng thái một dòng, chỉ có tên khoá', () => {
    expect(describeEnvResult({ status: 'created', generated: BOTH }, [])).toEqual([
      'Đã tạo apps/server/.env từ apps/server/.env.example; sinh ngẫu nhiên SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD.',
    ]);
    expect(describeEnvResult({ status: 'filled', generated: ['SEED_BOT_PASSWORD'] }, [])).toEqual([
      'Đã có apps/server/.env: giữ nguyên mọi giá trị đã có, chỉ điền mật khẩu ngẫu nhiên cho khoá đang trống hoặc ' +
        'thiếu: SEED_BOT_PASSWORD (giá trị chỉ ghi trong file, không in ra).',
    ]);
    expect(describeEnvResult({ status: 'kept' }, [])).toEqual(['Đã có apps/server/.env: giữ nguyên, không ghi đè.']);
  });

  it('khoá không điền được: thêm cảnh báo hướng dẫn tự đặt rồi chạy pnpm db:seed / pnpm seed:bots', () => {
    const lines = describeEnvResult({ status: 'kept', missing: ['SEED_ADMIN_PASSWORD'] }, []);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^Cảnh báo: không điền được SEED_ADMIN_PASSWORD .*pnpm db:seed .*pnpm seed:bots/);
  });

  it('không ghi được file: cảnh báo có mã lỗi và tên khoá', () => {
    const [line] = describeEnvResult({ status: 'write-failed', code: 'EPERM', missing: BOTH }, []);
    expect(line).toContain(
      'không ghi được apps/server/.env (EPERM) nên chưa điền SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD',
    );
    expect(line).toContain('pnpm db:seed');
  });

  it('file UTF-16: cảnh báo lưu lại dạng UTF-8', () => {
    const [line] = describeEnvResult({ status: 'unsupported-encoding' }, []);
    expect(line).toMatch(/^Cảnh báo: apps\/server\/\.env có byte NUL.*Lưu lại file dạng UTF-8/);
  });

  it('khoá lấy từ biến môi trường của tiến trình: báo không điền vào file', () => {
    expect(describeEnvResult({ status: 'kept' }, BOTH).at(-1)).toBe(
      'SEED_ADMIN_PASSWORD, SEED_BOT_PASSWORD đã đặt ở biến môi trường của tiến trình (thắng giá trị trong ' +
        'apps/server/.env): bootstrap không điền vào file.',
    );
  });
});

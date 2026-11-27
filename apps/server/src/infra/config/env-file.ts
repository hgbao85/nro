// Nạp `apps/server/.env` (thư mục làm việc của các script server) nếu có. Biến đã có trong môi trường
// thắng giá trị trong file. Không nạp khi NODE_ENV=test: lượt test chỉ cấu hình bằng env của tiến trình (AR-21).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadEnvFileIfPresent(env: NodeJS.ProcessEnv = process.env, cwd: string = process.cwd()): string | null {
  if (env.NODE_ENV === 'test') return null;
  const file = resolve(cwd, '.env');
  if (!existsSync(file)) return null;
  process.loadEnvFile(file);
  return file;
}

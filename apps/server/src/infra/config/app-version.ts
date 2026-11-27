// Đọc version của @dw/server từ package.json (src/infra/config và dist/infra/config cùng độ sâu).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const packageSchema = z.object({ version: z.string().min(1) });

export function readAppVersion(packageJsonPath = join(__dirname, '..', '..', '..', 'package.json')): string {
  try {
    const parsed = packageSchema.safeParse(JSON.parse(readFileSync(packageJsonPath, 'utf8')));
    return parsed.success ? parsed.data.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

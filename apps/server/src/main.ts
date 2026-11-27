// Điểm vào server (P1-14). Thứ tự: nạp `.env` nếu có → parse cấu hình (production thiếu secret thì in TÊN biến
// rồi thoát mã 1, AR-20) → tạo app → listen(PORT) không truyền host để nghe cả IPv4 và IPv6 (ARCHITECTURE.md mục 15.4).
import './infra/prisma/prisma-dotenv-guard'; // phải đứng đầu: chặn Prisma tự nạp .env
import 'reflect-metadata';
import { createApp } from './app.factory';
import { loadEnvFileIfPresent } from './infra/config/env-file';
import { loadConfigOrExit } from './infra/config/load-config';

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const config = loadConfigOrExit(process.env, {
    exit: (code) => process.exit(code),
    writeError: (line) => process.stderr.write(`${line}\n`),
  });
  const app = await createApp(config);
  await app.listen(config.PORT);
}

bootstrap().catch((err: unknown) => {
  process.stderr.write(
    `[dw-server] Khởi động thất bại: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`,
  );
  process.exit(1);
});

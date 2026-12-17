// Điểm vào server (P1-14). Thứ tự: nạp `.env` nếu có → parse cấu hình (production thiếu secret thì in TÊN biến
// rồi thoát mã 1, AR-20) → tạo app → hẹn chốt 15 s cho tắt êm (P1-33, AR-26) → listen(PORT) không truyền host để nghe
// cả IPv4 và IPv6 (ARCHITECTURE.md mục 15.4) → log `server.listening { port, pid }` (cổng thật đọc từ HTTP server, kể cả
// PORT=0 của test tiến trình con; `pid` là đích của `taskkill /F /PID`, A-301). Tắt êm xong mà còn nhân vật chưa
// lưu thì thoát mã 1 (D-52, `armShutdownExitCode`).
import './infra/prisma/prisma-dotenv-guard'; // phải đứng đầu: chặn Prisma tự nạp .env
import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import { createApp } from './app.factory';
import { loadEnvFileIfPresent } from './infra/config/env-file';
import { loadConfigOrExit } from './infra/config/load-config';
import { ShutdownOutcome } from './modules/session';
import {
  armShutdownExitCode,
  armShutdownWatchdog,
  processExitCodeDeps,
  processWatchdogDeps,
} from './shutdown-watchdog';

async function bootstrap(): Promise<void> {
  loadEnvFileIfPresent();
  const config = loadConfigOrExit(process.env, {
    exit: (code) => process.exit(code),
    writeError: (line) => process.stderr.write(`${line}\n`),
  });
  const app = await createApp(config);
  armShutdownWatchdog(processWatchdogDeps(new Logger('Shutdown')));
  const outcome = app.get(ShutdownOutcome);
  armShutdownExitCode(() => outcome.lostData, processExitCodeDeps);
  await app.listen(config.PORT);
  const address = (app.getHttpServer() as { address(): AddressInfo | string | null }).address();
  const port = address !== null && typeof address === 'object' ? address.port : config.PORT;
  new Logger('Bootstrap').log({ msg: 'server.listening', port, pid: process.pid });
}

bootstrap().catch((err: unknown) => {
  process.stderr.write(
    `[dw-server] Khởi động thất bại: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}\n`,
  );
  process.exit(1);
});

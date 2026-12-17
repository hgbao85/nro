// Điểm vào `pnpm bots` (P1-53, ARCHITECTURE.md mục 15.2). Mã thoát: 0 = không tiêu chí nào trượt; 1 = có ngưỡng
// trượt; 2 = lỗi chuẩn bị (tham số, env, server, bot, trình quan sát); 130 = Ctrl+C (vẫn ghi báo cáo dở dang).
// `start` chạy `node --import tsx` (không qua tiến trình chuyển tiếp của tsx, nên Ctrl+C luôn tới trình xử lý bên dưới).
// Dưới `pnpm bots` trên Windows, pnpm trả dấu nhắc ngay với mã của nó; công cụ vẫn dọn dẹp và ghi báo cáo (USAGE).
// Không in mật khẩu: env chỉ nêu tên biến, mọi thông báo lỗi đi qua `redact`.
import * as path from 'node:path';
import { defaultOutPath, writeReport } from './build-report';
import { parseLoadArgs, USAGE } from './cli-args';
import { type LoadEnv, LoadEnvError, readServerEnvFile, redact, resolveLoadEnv, resolveTargets } from './env';
import { runLoad } from './run-load';
import { messageOf } from './setup-error';
import { summaryLines } from './summary';
import { EXIT_INTERRUPTED, EXIT_SETUP } from './verdict';

/** Gốc repo: tools/load-bot/src → ../../.. */
const ROOT_DIR = path.resolve(__dirname, '..', '..', '..');

const log = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

/** Mật khẩu bot để che trong thông báo lỗi bất ngờ (rỗng trước khi đọc env). */
let secret = '';

async function main(): Promise<number> {
  const parsed = parseLoadArgs(process.argv.slice(2));
  if (parsed.kind === 'help') {
    log(USAGE);
    return 0;
  }
  if (parsed.kind === 'error') {
    log(`${parsed.message}\n\n${USAGE}`);
    return EXIT_SETUP;
  }
  const args = parsed.args;
  let env: LoadEnv;
  try {
    env = resolveLoadEnv(process.env, readServerEnvFile(path.join(ROOT_DIR, 'apps', 'server', '.env')));
    secret = env.botPassword;
  } catch (error) {
    if (error instanceof LoadEnvError) {
      log(error.message);
      return EXIT_SETUP;
    }
    throw error;
  }
  const targets = resolveTargets(args, env);
  const startedAt = new Date();
  // Đường dẫn tương đối của --out tính từ thư mục người dùng gọi `pnpm bots` (pnpm đặt INIT_CWD).
  const baseDir = process.env.INIT_CWD ?? process.cwd();
  const file = args.out === null ? defaultOutPath(ROOT_DIR, startedAt, args) : path.resolve(baseDir, args.out);

  const controller = new AbortController();
  let interrupts = 0;
  process.on('SIGINT', () => {
    interrupts += 1;
    if (interrupts > 1) process.exit(EXIT_INTERRUPTED); // Ctrl+C lần hai: thoát ngay, không chờ dọn dẹp
    log('Nhận Ctrl+C: dừng đo, dọn dẹp và ghi báo cáo dở dang (Ctrl+C lần nữa để thoát ngay)...');
    controller.abort();
  });

  log(`Bot tải: ${args.count} bot trên ${args.map}, đo ${args.durationSec} s, quan sát ${args.observer}`);
  const built = await runLoad({ args, env, targets, rootDir: ROOT_DIR, log, signal: controller.signal });
  writeReport(file, built.report);
  for (const line of summaryLines(built.report, file)) log(redact(line, env.botPassword));
  if (built.schemaIssues.length > 0) {
    log(`Báo cáo sai hợp đồng ${built.report.schema} (lỗi của công cụ): ${built.schemaIssues.slice(0, 5).join('; ')}`);
  }
  return built.exitCode;
}

function finish(code: number): void {
  process.exitCode = code;
  // Mọi tài nguyên đã đóng thì tiến trình tự thoát; còn handle nào giữ vòng lặp thì thoát sau 5 s.
  setTimeout(() => process.exit(code), 5_000).unref();
}

main().then(finish, (error: unknown) => {
  log(`Lỗi không lường trước: ${redact(messageOf(error), secret)}`);
  finish(EXIT_SETUP);
});

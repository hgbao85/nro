// Bắt nguyên văn các dòng log JSON mà pino của một app test ghi ra (NT1-07: không có mật khẩu rõ trong log; PROTOCOL.md
// mục 11.6). Hai logger pino cùng ghi: logger của middleware pino-http (`PinoLogger.root`, mọi log trong request) và
// logger ngoài request của nestjs-pino (singleton của tiến trình). Trong lúc bắt: cả hai hạ xuống mức `trace` để mọi
// dòng đều được tuần tự hoá (sau redact), và `write` của stream đích được thay bằng hàm ghi vào bộ nhớ (không in ra
// stdout của lượt test). `stop()` trả lại mức log và stream cũ.
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PinoLogger } from 'nestjs-pino';
import pino from 'pino';

export interface LogCapture {
  /** Toàn bộ chuỗi đã ghi từ lúc bắt đầu (mỗi dòng log là một JSON kết thúc bằng xuống dòng). */
  text(): string;
  stop(): void;
}

interface WritableStream {
  write: (chunk: string) => boolean;
}

const isWritable = (value: unknown): value is WritableStream =>
  typeof value === 'object' && value !== null && typeof Reflect.get(value, 'write') === 'function';

/** Gọi ngay sau khi tạo `app` (trước khi tạo app khác): `PinoLogger.root` là logger middleware của app mới nhất. */
export async function captureAppLogs(app: NestExpressApplication): Promise<LogCapture> {
  // Ngoài request, `PinoLogger.logger` trả logger dùng chung của tiến trình (log của timer, audit flush...).
  const outOfContext = (await app.resolve(PinoLogger)).logger;
  const loggers = [...new Set([PinoLogger.root, outOfContext])];
  const chunks: string[] = [];
  const restores: Array<() => void> = [];

  for (const logger of loggers) {
    const level = logger.level;
    logger.level = 'trace';
    restores.push(() => {
      logger.level = level;
    });
  }
  const streams = new Set(loggers.map((logger): unknown => Reflect.get(logger, pino.symbols.streamSym)));
  for (const stream of streams) {
    if (!isWritable(stream)) throw new Error('log-capture: logger pino không có stream ghi được');
    const ownWrite = Object.prototype.hasOwnProperty.call(stream, 'write');
    const original = stream.write;
    stream.write = (chunk: string): boolean => {
      chunks.push(chunk);
      return true;
    };
    restores.push(() => {
      if (ownWrite) stream.write = original;
      else Reflect.deleteProperty(stream, 'write');
    });
  }

  return {
    text: () => chunks.join(''),
    stop: () => {
      for (const restore of restores.splice(0).reverse()) restore();
    },
  };
}

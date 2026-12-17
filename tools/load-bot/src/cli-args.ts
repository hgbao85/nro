// Tham số dòng lệnh của `pnpm bots` (P1-53, ARCHITECTURE.md mục 15.2). Bốn tham số bắt buộc của lệnh nghiệm thu
// (`--count`, `--map`, `--duration`, `--spread`) cộng các tuỳ chọn có mặc định. Lỗi trả về thông báo tiếng Việt nêu tên
// tham số và giá trị nhận được; không có tham số nào chứa bí mật.
import { parseArgs } from 'node:util';
import { isMapId, MAP_IDS, type MapId } from '@dw/shared';

export const OBSERVER_MODES = ['desktop', 'mobile', 'none'] as const;
export type ObserverMode = (typeof OBSERVER_MODES)[number];

export interface LoadArgs {
  /** Số bot (bot001…botNNN). */
  count: number;
  map: MapId;
  /** Cửa sổ đo ổn định (giây), không gồm đăng nhập, gom bot và khởi động. */
  durationSec: number;
  /** Bề rộng dải bot đi lại (px), tâm là spawn `default` của map. */
  spreadPx: number;
  seed: number;
  /** Khởi động trước cửa sổ đo (giây). */
  warmupSec: number;
  /** Khoảng cách giữa hai lần đăng nhập bot (ms). */
  rampMs: number;
  /** Chu kỳ đọc `GET /api/dev/metrics` (ms). */
  pollMs: number;
  /** Khoảng trung bình giữa hai tin chat của một bot (giây); 0 = tắt chat. */
  chatEverySec: number;
  observer: ObserverMode;
  /** Hệ số làm chậm CPU của trình duyệt quan sát (chỉ `--observer mobile`). */
  cpuThrottle: number;
  /** URL server; null = env `DW_LOAD_SERVER_URL` hoặc `http://localhost:${PORT}`. */
  server: string | null;
  /** URL client; null = env `DW_LOAD_CLIENT_URL` hoặc `http://localhost:${CLIENT_PORT}`. */
  client: string | null;
  /** File JSON kết quả; null = `load-results/<UTC>-<map>-c<count>-<observer>.json` ở gốc repo. */
  out: string | null;
  /** Mở cửa sổ trình duyệt quan sát (mặc định chạy headless mới). */
  headed: boolean;
}

export type ParseResult = { kind: 'ok'; args: LoadArgs } | { kind: 'help' } | { kind: 'error'; message: string };

interface IntSpec {
  min: number;
  max: number;
}

const COUNT: IntSpec = { min: 1, max: 999 };
const DURATION: IntSpec = { min: 10, max: 3600 };
const SPREAD: IntSpec = { min: 0, max: 10_000 };
const SEED: IntSpec = { min: 0, max: 4_294_967_295 };
const WARMUP: IntSpec = { min: 0, max: 600 };
const RAMP: IntSpec = { min: 0, max: 10_000 };
const POLL: IntSpec = { min: 500, max: 10_000 };
const CHAT_EVERY: IntSpec = { min: 0, max: 3600 };
const CPU_THROTTLE: IntSpec = { min: 1, max: 20 };

export const DEFAULTS = {
  seed: 1,
  warmupSec: 10,
  rampMs: 250,
  pollMs: 1000,
  chatEverySec: 30,
  observer: 'desktop' as ObserverMode,
  cpuThrottle: 4,
} as const;

export const USAGE = [
  'Cách dùng: pnpm bots --count <N> --map <mapId> --duration <giây> --spread <px> [tuỳ chọn]',
  '',
  'Bắt buộc:',
  `  --count <N>          số bot ${COUNT.min}–${COUNT.max} (tài khoản bot001… của pnpm seed:bots)`,
  `  --map <mapId>        một trong: ${MAP_IDS.join(', ')}`,
  `  --duration <giây>    cửa sổ đo ổn định ${DURATION.min}–${DURATION.max}, sau khi gom bot và khởi động`,
  `  --spread <px>        bề rộng dải bot đi lại ${SPREAD.min}–${SPREAD.max}, tâm là spawn default`,
  'Tuỳ chọn:',
  `  --observer <chế độ>  desktop | mobile | none (mặc định ${DEFAULTS.observer})`,
  `  --cpu-throttle <n>   làm chậm CPU trình duyệt mobile (mặc định ${DEFAULTS.cpuThrottle})`,
  `  --seed <n>           seed ngẫu nhiên (mặc định ${DEFAULTS.seed})`,
  `  --warmup <giây>      khởi động trước cửa sổ đo (mặc định ${DEFAULTS.warmupSec})`,
  `  --ramp-ms <ms>       khoảng cách giữa hai lần đăng nhập bot (mặc định ${DEFAULTS.rampMs})`,
  `  --poll-ms <ms>       chu kỳ đọc GET /api/dev/metrics (mặc định ${DEFAULTS.pollMs})`,
  `  --chat-every <giây>  khoảng trung bình giữa hai tin chat của một bot, 0 = tắt (mặc định ${DEFAULTS.chatEverySec})`,
  '  --server <url>       server (mặc định env DW_LOAD_SERVER_URL hoặc http://localhost:<PORT>)',
  '  --client <url>       client cho trình duyệt quan sát (mặc định env DW_LOAD_CLIENT_URL hoặc http://localhost:<CLIENT_PORT>)',
  '  --out <file>         file JSON kết quả (mặc định load-results/<UTC>-<map>-c<N>-<observer>.json)',
  '  --headed             mở cửa sổ trình duyệt quan sát',
  '  --help               in hướng dẫn này',
  '',
  'Mã thoát: 0 không tiêu chí nào trượt, 1 có ngưỡng trượt, 2 lỗi chuẩn bị, 130 Ctrl+C (vẫn ghi báo cáo dở dang).',
  'Ctrl+C dưới `pnpm bots` trên Windows: dấu nhắc về ngay với mã thoát của pnpm (không phải 130), công cụ vẫn dọn dẹp',
  'rồi in tóm tắt và dòng "File JSON:"; chờ dòng đó rồi mới đóng terminal. Muốn thấy mã 130 thì chạy thẳng sau',
  '`pnpm build:shared`: cd tools/load-bot; node --import tsx src/main.ts <tham số>',
  'Giới hạn của server (apps/server/.env hoặc env, khởi động lại server sau khi đổi): RL_LOGIN_PER_10MIN_PER_IP=1000',
  'cho lần chạy tải; RL_SOCKET_CONNECT_PER_MIN_PER_IP (mặc định 60 kết nối socket mỗi 60 s mỗi IP) ≥ N + 2 khi chạy',
  'hơn khoảng 58 bot, hoặc chờ 60 s giữa hai lượt.',
].join('\n');

class ArgError extends Error {}

function parseIntOption(flag: string, raw: string | undefined, spec: IntSpec, fallback?: number): number {
  if (raw === undefined) {
    if (fallback !== undefined) return fallback;
    throw new ArgError(`Thiếu ${flag} (bắt buộc).`);
  }
  const value = raw.trim();
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < spec.min || n > spec.max) {
    throw new ArgError(`${flag} phải là số nguyên trong khoảng ${spec.min}–${spec.max} (nhận "${raw}").`);
  }
  return n;
}

function parseUrlOption(flag: string, raw: string | undefined): string | null {
  if (raw === undefined) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new ArgError(`${flag} không phải URL hợp lệ (nhận "${raw}").`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ArgError(`${flag} phải là URL http hoặc https (nhận "${raw}").`);
  }
  return url.origin;
}

function parseMap(raw: string | undefined): MapId {
  if (raw === undefined) throw new ArgError('Thiếu --map (bắt buộc).');
  const value = raw.trim();
  if (!isMapId(value)) throw new ArgError(`--map "${raw}" không có; dùng một trong: ${MAP_IDS.join(', ')}.`);
  return value;
}

function parseObserver(raw: string | undefined): ObserverMode {
  if (raw === undefined) return DEFAULTS.observer;
  const value = raw.trim();
  const found = OBSERVER_MODES.find((m) => m === value);
  if (found === undefined) throw new ArgError(`--observer "${raw}" không hợp lệ; dùng: ${OBSERVER_MODES.join(', ')}.`);
  return found;
}

const OPTIONS = {
  count: { type: 'string' },
  map: { type: 'string' },
  duration: { type: 'string' },
  spread: { type: 'string' },
  seed: { type: 'string' },
  warmup: { type: 'string' },
  'ramp-ms': { type: 'string' },
  'poll-ms': { type: 'string' },
  'chat-every': { type: 'string' },
  observer: { type: 'string' },
  'cpu-throttle': { type: 'string' },
  server: { type: 'string' },
  client: { type: 'string' },
  out: { type: 'string' },
  headed: { type: 'boolean' },
  help: { type: 'boolean' },
} as const;

function readValues(tokens: string[]) {
  return parseArgs({ args: tokens, options: OPTIONS, strict: true, allowPositionals: false }).values;
}

/** Phân tích `argv` (không gồm node và file script). `--` đứng riêng (pnpm chuyển tiếp) được bỏ qua. */
export function parseLoadArgs(argv: readonly string[]): ParseResult {
  const tokens = argv.filter((t) => t !== '--');
  let values: ReturnType<typeof readValues>;
  try {
    values = readValues(tokens);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { kind: 'error', message: `Tham số không hợp lệ: ${message}` };
  }
  if (values.help === true) return { kind: 'help' };
  try {
    const args: LoadArgs = {
      count: parseIntOption('--count', values.count, COUNT),
      map: parseMap(values.map),
      durationSec: parseIntOption('--duration', values.duration, DURATION),
      spreadPx: parseIntOption('--spread', values.spread, SPREAD),
      seed: parseIntOption('--seed', values.seed, SEED, DEFAULTS.seed),
      warmupSec: parseIntOption('--warmup', values.warmup, WARMUP, DEFAULTS.warmupSec),
      rampMs: parseIntOption('--ramp-ms', values['ramp-ms'], RAMP, DEFAULTS.rampMs),
      pollMs: parseIntOption('--poll-ms', values['poll-ms'], POLL, DEFAULTS.pollMs),
      chatEverySec: parseIntOption('--chat-every', values['chat-every'], CHAT_EVERY, DEFAULTS.chatEverySec),
      observer: parseObserver(values.observer),
      cpuThrottle: parseIntOption('--cpu-throttle', values['cpu-throttle'], CPU_THROTTLE, DEFAULTS.cpuThrottle),
      server: parseUrlOption('--server', values.server),
      client: parseUrlOption('--client', values.client),
      out: values.out === undefined || values.out.trim() === '' ? null : values.out.trim(),
      headed: values.headed === true,
    };
    return { kind: 'ok', args };
  } catch (error) {
    if (error instanceof ArgError) return { kind: 'error', message: error.message };
    throw error;
  }
}

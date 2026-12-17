import { describe, expect, it } from 'vitest';
import { preflight, READY_POLL_MS, READY_WAIT_MS, type PreflightPlan, type ReadyWait } from './preflight';
import { RestError, type RestClient } from './rest-client';
import { SetupError } from './setup-error';

const rest = {
  baseUrl: 'http://localhost:3000',
  health: () => Promise.resolve('0.1.0'),
  devMetrics: () => Promise.resolve({}),
} as unknown as RestClient;

const plan = (over: Partial<PreflightPlan> = {}): PreflightPlan => ({
  count: 20,
  seedBotCount: 20,
  socketConnects: 21,
  socketConnectPerMinPerIp: 60,
  ...over,
});

/** Đồng hồ giả: `sleep` chỉ cộng thời gian, không chờ thật. */
function fakeWait(): Partial<ReadyWait> & { slept: () => number } {
  let t = 0;
  return {
    now: () => t,
    sleep: (ms) => {
      t += ms;
      return Promise.resolve();
    },
    slept: () => t,
  };
}

/** RestClient giả: `health` lỗi theo danh sách rồi trả '0.1.0'; đếm số lần gọi. */
function flakyRest(healthErrors: unknown[], devMetrics: () => Promise<unknown> = () => Promise.resolve({})) {
  const calls = { health: 0, devMetrics: 0 };
  const client = {
    baseUrl: 'http://localhost:3000',
    health: () => {
      const error = healthErrors[calls.health];
      calls.health += 1;
      return error === undefined ? Promise.resolve('0.1.0') : Promise.reject(error);
    },
    devMetrics: () => {
      calls.devMetrics += 1;
      return devMetrics();
    },
  } as unknown as RestClient;
  return { client, calls };
}

const refused = (): Error => new TypeError('fetch failed');

describe('preflight', () => {
  it('lệnh nghiệm thu với env mặc định → không cảnh báo', async () => {
    expect(await preflight(rest, plan())).toEqual({ serverVersion: '0.1.0', warnings: [] });
  });

  it('số kết nối socket của lượt vượt RL_SOCKET_CONNECT_PER_MIN_PER_IP → cảnh báo nêu giá trị cần đặt', async () => {
    const { warnings } = await preflight(rest, plan({ count: 80, seedBotCount: 80, socketConnects: 81 }));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('81 kết nối socket');
    expect(warnings[0]).toContain('RL_SOCKET_CONNECT_PER_MIN_PER_IP ≥ 82');
    const edge = await preflight(rest, plan({ count: 60, seedBotCount: 60, socketConnects: 60 }));
    expect(edge.warnings).toEqual([]);
  });
});

describe('preflight — chờ server của `pnpm dev` khởi động lại sau `pnpm build:shared`', () => {
  it('/health lỗi kết nối rồi 503 rồi 200 → chờ rồi chạy tiếp', async () => {
    const wait = fakeWait();
    const { client, calls } = flakyRest([refused(), new RestError('GET /health', 503, null)]);
    expect(await preflight(client, plan(), wait)).toEqual({ serverVersion: '0.1.0', warnings: [] });
    expect(calls).toEqual({ health: 3, devMetrics: 1 });
    expect(wait.slept()).toBe(2 * READY_POLL_MS);
  });

  it('/health lỗi mãi → SetupError sau 30 s, thông báo nêu đã chờ', async () => {
    const wait = fakeWait();
    const { client, calls } = flakyRest(Array.from({ length: 1_000 }, refused));
    const error = await preflight(client, plan(), wait).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SetupError);
    expect((error as SetupError).message).toContain('chưa sẵn sàng');
    expect((error as SetupError).message).toContain(`đã chờ ${READY_WAIT_MS / 1000} s`);
    expect(wait.slept()).toBeLessThanOrEqual(READY_WAIT_MS);
    expect(wait.slept()).toBeGreaterThan(READY_WAIT_MS - 2 * READY_POLL_MS);
    expect(calls.devMetrics).toBe(0);
  });

  it('/health trả 4xx → SetupError ngay, không thử lại', async () => {
    const wait = fakeWait();
    const { client, calls } = flakyRest([new RestError('GET /health', 404, null)]);
    await expect(preflight(client, plan(), wait)).rejects.toBeInstanceOf(SetupError);
    expect(calls.health).toBe(1);
    expect(wait.slept()).toBe(0);
  });

  it('GET /api/dev/metrics 404 → SetupError ngay (chưa bật DEV_TOOLS), không thử lại', async () => {
    const wait = fakeWait();
    const { client, calls } = flakyRest([], () => Promise.reject(new RestError('GET /api/dev/metrics', 404, null)));
    const error = await preflight(client, plan(), wait).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SetupError);
    expect((error as SetupError).message).toContain('DEV_TOOLS=true');
    expect(calls.devMetrics).toBe(1);
    expect(wait.slept()).toBe(0);
  });

  it('Ctrl+C trong lúc chờ → thôi thử lại', async () => {
    const controller = new AbortController();
    const wait = fakeWait();
    const { client, calls } = flakyRest(Array.from({ length: 1_000 }, refused));
    const sleep = wait.sleep;
    const run = preflight(client, plan(), {
      ...wait,
      signal: controller.signal,
      sleep: (ms) => {
        if (calls.health === 3) controller.abort();
        return sleep === undefined ? Promise.resolve() : sleep(ms);
      },
    });
    await expect(run).rejects.toBeInstanceOf(SetupError);
    expect(calls.health).toBe(4);
  });
});

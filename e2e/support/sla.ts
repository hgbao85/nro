// Gate hành vi và phép đo hiệu năng (QA-P1-12): cùng một kịch bản chạy ở hai chế độ.
// - Gate (`pnpm test:e2e`, project chromium/firefox/webkit): chỉ kiểm hành vi. Số đo thời gian chỉ so với giới hạn
//   chống treo (`antiHangMs`, ≥ 5 lần SLA và không dưới vài giây), để máy bận 100 % CPU không làm gate đỏ.
// - Perf (`pnpm test:perf`, project `perf`, Chromium, 1 worker, máy rảnh): so đúng ngưỡng SLA của tài liệu (`slaMs`,
//   không nới) và in bảng số đo (support/perf-reporter.ts đọc các attachment `perf:*`).
// Test có phần đo mang tag `@sla` (chạy ở cả hai chế độ); test chỉ để đo (2 phút, D-01) mang tag `@perf` (chỉ ở perf).
// Mọi khoảng thời gian được đo trong trang (performance.now(), Date.now() của trang, MutationObserver, log frame trong
// trang), không đo bằng nhịp đọc của Playwright.
import { expect, type TestInfo } from '@playwright/test';
import type { MachineLoad } from './machine-load';

export const PERF_PROJECT = 'perf';
export const PERF_ATTACHMENT_PREFIX = 'perf:';
/** Attachment dữ liệu chỉ để báo cáo (không phải số đo, không ngưỡng); perf-reporter gom vào `data` của bản tóm tắt. */
export const PERF_DATA_PREFIX = 'perf-data:';
/** Tag của test chạy ở gate (giới hạn chống treo) và ở perf (ngưỡng SLA). */
export const SLA_TAG = '@sla';
/** Tag của test chỉ chạy ở perf. */
export const PERF_TAG = '@perf';

export function isPerfRun(testInfo: TestInfo): boolean {
  return testInfo.project.name === PERF_PROJECT;
}

export type PerfOp = '<=' | '>=' | '==';

export interface PerfMetric {
  /** Mã tiêu chí + mô tả ngắn, ví dụ "NT1-33 HUD đổi (trung vị 3 lần)". */
  name: string;
  value: number | null;
  unit: string;
  /** Ngưỡng của tài liệu; `null` = số đo tham khảo, không có ngưỡng. */
  limit: number | null;
  op: PerfOp | null;
  /** Đạt ngưỡng tài liệu (không phải giới hạn chống treo); `null` khi không có ngưỡng hoặc không đo được. */
  pass: boolean | null;
  samples?: readonly number[];
  /** % bận CPU cả máy trong cửa sổ đo (support/machine-load.ts), nếu có. */
  cpuBusyPercent: number | null;
  note?: string;
}

export type PerfInput = Omit<PerfMetric, 'pass' | 'cpuBusyPercent' | 'limit' | 'op'> & {
  limit?: number | null;
  op?: PerfOp | null;
  load?: MachineLoad;
};

function passes(value: number | null, limit: number | null, op: PerfOp | null): boolean | null {
  if (value === null || !Number.isFinite(value) || limit === null || op === null) return null;
  if (op === '<=') return value <= limit;
  if (op === '>=') return value >= limit;
  return value === limit;
}

/** Ghi một số đo vào báo cáo (attachment `perf:<name>`); ở cả gate lẫn perf, không làm đỏ test. */
export async function recordPerf(testInfo: TestInfo, input: PerfInput): Promise<PerfMetric> {
  const { load, ...rest } = input;
  const limit = rest.limit ?? null;
  const op = rest.op ?? null;
  const metric: PerfMetric = {
    ...rest,
    limit,
    op,
    pass: passes(rest.value, limit, op),
    cpuBusyPercent: load?.busyPercent ?? null,
  };
  await testInfo.attach(`${PERF_ATTACHMENT_PREFIX}${rest.name}`, {
    body: JSON.stringify(metric, null, 2),
    contentType: 'application/json',
  });
  return metric;
}

/** Ghi một khối dữ liệu chỉ để báo cáo vào perf-summary.json (`data`); không có ngưỡng, không làm đỏ test. */
export async function recordPerfData(testInfo: TestInfo, name: string, data: unknown): Promise<void> {
  await testInfo.attach(`${PERF_DATA_PREFIX}${name}`, {
    body: JSON.stringify(data, null, 2),
    contentType: 'application/json',
  });
}

export interface TimingLimit {
  /** Ngưỡng của tài liệu (ms). */
  slaMs: number;
  /** Giới hạn chống treo của gate (ms). */
  antiHangMs: number;
}

/**
 * Ngưỡng thời gian của các tiêu chí đo trong E2E. `slaMs` chép đúng tài liệu (ROADMAP mục 4, MASTER_SPEC); giới hạn
 * chống treo ≥ 5 lần SLA và không dưới 5 s; phép đo có đi qua server (REST, handshake, snapshot) dùng ≥ 15 s vì máy
 * 100 % CPU có lúc trả lời một REST đơn giản sau gần 10 s (A-349). Giới hạn chống treo chỉ bắt "không bao giờ xảy ra",
 * không đo tốc độ.
 */
export const LIMITS = {
  /** NT1-33: công cụ dev đổi chỉ số → HUD đổi ≤ 500 ms (đi qua REST và `player:stats`). */
  hud: { slaMs: 500, antiHangMs: 15_000 },
  /** NT1-19: `fadeInDoneAt − mapEnterAt` ≤ 2 s trên localhost. */
  portalFade: { slaMs: 2_000, antiHangMs: 20_000 },
  /** NT1-22: hai người cùng khu thấy nhau ≤ 1 s. */
  see: { slaMs: 1_000, antiHangMs: 15_000 },
  /** NT1-25, NT1-30, D-26: người khác thấy biến mất ≤ 1 s (qua cổng, đóng tab, thoát, đăng xuất). */
  despawn: { slaMs: 1_000, antiHangMs: 15_000 },
  /** NT1-29: kết nối thứ hai → kết nối cũ nhận `kicked` ≤ 1 s (đi qua handshake đầy đủ ở server). */
  kick: { slaMs: 1_000, antiHangMs: 20_000 },
  /** NT1-35: giữ D rồi mất focus → nhân vật dừng ≤ 200 ms (bước dự đoán cục bộ, không qua server). */
  blurStop: { slaMs: 200, antiHangMs: 5_000 },
} as const satisfies Record<string, TimingLimit>;

/**
 * Kiểm một khoảng thời gian đã đo trong trang: gate so với `antiHangMs`, perf so với `slaMs` (soft, để mọi số đo của
 * test vẫn được ghi). Luôn ghi số đo kèm mức bận CPU.
 */
export async function expectTiming(
  testInfo: TestInfo,
  name: string,
  limit: TimingLimit,
  valueMs: number,
  extra: { load?: MachineLoad; samples?: readonly number[]; note?: string } = {},
): Promise<void> {
  const perf = isPerfRun(testInfo);
  await recordPerf(testInfo, {
    name,
    value: Number.isFinite(valueMs) ? Math.round(valueMs * 10) / 10 : null,
    unit: 'ms',
    limit: limit.slaMs,
    op: '<=',
    ...(extra.samples !== undefined ? { samples: extra.samples } : {}),
    ...(extra.note !== undefined ? { note: extra.note } : {}),
    ...(extra.load !== undefined ? { load: extra.load } : {}),
  });
  const bound = perf ? limit.slaMs : limit.antiHangMs;
  const kind = perf ? 'SLA' : 'giới hạn chống treo';
  const message = `${name}: ${Math.round(valueMs)} ms, ${kind} ${bound} ms. ${extra.load?.note ?? ''}`;
  if (perf) expect.soft(valueMs, message).toBeLessThanOrEqual(bound);
  else expect(valueMs, message).toBeLessThanOrEqual(bound);
}

/** Hạn chờ một điều kiện hành vi trên máy bận (không phải ngưỡng đo): trạng thái UI/thế giới đổi, nhân vật đi được. */
export const WAIT = {
  /**
   * Trạng thái đổi sau một thao tác (HUD, lớp phủ, cửa sổ, điểm mini-map, entity người khác). Trang game bị bỏ đói CPU
   * có lúc vài giây mới có một frame, nên lớp phủ hay entity có thể hiện sau hơn 30 s (QA-P1-12).
   */
  stateMs: 60_000,
  /** Đi bộ/chạy tới một vị trí hoặc qua cổng. */
  travelMs: 60_000,
  /** Vào thế giới từ lúc bấm `char-play` (WebKit sinh texture trên luồng chính, A-188). */
  enterMs: 120_000,
} as const;

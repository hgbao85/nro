// Bộ lấy mẫu trong trang cho NT1-23/NT1-24 (A-303, A-304): vòng requestAnimationFrame đọc `__DW_DEBUG__` một lần mỗi rAF
// và giữ một bản ghi gọn cho mỗi `frame` mới (bỏ bản trùng frame). Dùng để: (1) đối chiếu `smoothness.stepPx.*.max`
// của bộ đo trong client (chỉ tính cặp frame liên tiếp n−1, n và bỏ frame `snap`, như C4.2 (b)); (2) xem anim/cờ của
// một người chơi khác theo thứ tự frame (NT1-24, `waitSampled`: chờ trong trang, không lỡ pha ngắn như cú nhảy dù
// Playwright trễ khi máy bận). Không đổi trạng thái game.
import type { Page } from '@playwright/test';
import type { DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';

/** [eid, x, y, anim, flags, snap?1:0] — x, y là vị trí đã nội suy đang vẽ. */
export type SampledEntity = [number, number, number, number, number, number];

export interface SmoothRecord {
  /** `__DW_DEBUG__.frame`. */
  f: number;
  /** `__DW_DEBUG__.now` (performance.now() của frame). */
  t: number;
  /** Date.now() của trang lúc đọc (cùng đồng hồ hệ thống với tiến trình test). */
  w: number;
  /** `self.render` hoặc null. */
  s: [number, number] | null;
  e: SampledEntity[];
}

const KEY = '__e2eSmoothSampler';

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

interface SamplerState {
  running: boolean;
  last: number;
  records: SmoothRecord[];
}

/** Bắt đầu lấy mẫu (gọi lại thì bắt đầu lượt mới). */
export async function startSampler(page: Page): Promise<void> {
  await page.evaluate((key) => {
    const w = window as unknown as DebugWindow & Record<string, unknown>;
    const state: SamplerState = { running: true, last: -1, records: [] };
    w[key] = state;
    const tick = (): void => {
      if (!state.running) return;
      const d = w.__DW_DEBUG__;
      if (d !== null && d !== undefined && d.frame !== state.last) {
        state.last = d.frame;
        state.records.push({
          f: d.frame,
          t: d.now,
          w: Date.now(),
          s: d.self === null ? null : [d.self.render.x, d.self.render.y],
          e: d.entities.map((x) => [x.eid, x.x, x.y, x.anim, x.flags, x.mode === 'snap' ? 1 : 0]),
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, KEY);
}

/**
 * Chỉ dừng ghi (đặt cờ, không trả bản ghi): việc rẻ, dùng trước lần đọc số đo cuối để cửa sổ mẫu kết thúc trong cửa
 * sổ đo. Kéo bản ghi về (`stopSampler`) thì để sau lần đọc đó: trang phải tuần tự hoá vài nghìn bản ghi trên luồng
 * chính, chặn nó vài trăm ms (frame và `world:snapshot` dồn lại), nên không được nằm trong cửa sổ đo.
 */
export async function freezeSampler(page: Page): Promise<void> {
  await page.evaluate((key) => {
    const state = (window as unknown as Record<string, unknown>)[key] as SamplerState | undefined;
    if (state !== undefined) state.running = false;
  }, KEY);
}

/** Dừng (nếu chưa `freezeSampler`) và lấy mọi bản ghi của lượt hiện tại. */
export async function stopSampler(page: Page): Promise<SmoothRecord[]> {
  return page.evaluate((key) => {
    const w = window as unknown as Record<string, unknown>;
    const state = w[key] as SamplerState | undefined;
    if (state === undefined) return [];
    state.running = false;
    return state.records;
  }, KEY);
}

export interface SamplerSteps {
  records: number;
  /** Số cặp bản ghi có frame liên tiếp (n−1, n). */
  consecutivePairs: number;
  /** Bản ghi bị lỡ (khoảng trống frame giữa hai lần rAF của bộ lấy mẫu). */
  missedFrames: number;
  selfMax: number | null;
  othersMax: number | null;
}

function maxOf(current: number | null, value: number): number {
  return current === null ? value : Math.max(current, value);
}

/** Bước lớn nhất giữa hai frame liên tiếp, cho mình (`self.render`) và cho người khác (bỏ frame `snap`). */
export function samplerSteps(records: readonly SmoothRecord[]): SamplerSteps {
  let selfMax: number | null = null;
  let othersMax: number | null = null;
  let consecutivePairs = 0;
  let missedFrames = 0;
  for (let i = 1; i < records.length; i += 1) {
    const a = records[i - 1];
    const b = records[i];
    if (a === undefined || b === undefined) continue;
    if (b.f !== a.f + 1) {
      missedFrames += Math.max(0, b.f - a.f - 1);
      continue;
    }
    consecutivePairs += 1;
    if (a.s !== null && b.s !== null) selfMax = maxOf(selfMax, Math.hypot(b.s[0] - a.s[0], b.s[1] - a.s[1]));
    for (const eb of b.e) {
      const ea = a.e.find((x) => x[0] === eb[0]);
      if (ea === undefined || eb[5] === 1) continue;
      othersMax = maxOf(othersMax, Math.hypot(eb[1] - ea[1], eb[2] - ea[2]));
    }
  }
  return { records: records.length, consecutivePairs, missedFrames, selfMax, othersMax };
}

/** Anim và cờ của entity `eid` theo thời gian (Date.now() của trang). */
export function entityTimeline(
  records: readonly SmoothRecord[],
  eid: number,
): { w: number; anim: number; flags: number }[] {
  const out: { w: number; anim: number; flags: number }[] = [];
  for (const r of records) {
    const e = r.e.find((x) => x[0] === eid);
    if (e !== undefined) out.push({ w: r.w, anim: e[3], flags: e[4] });
  }
  return out;
}

/**
 * Chờ (trong trang, mỗi rAF) tới khi bộ lấy mẫu đang chạy có bản ghi, kể từ chỉ số `from`, mà entity `eid` có anim
 * thuộc `anims` và hướng mặt đúng `facingLeft` (cờ FACING_LEFT = 1). Trả chỉ số bản ghi đó (mốc `from` cho pha sau, nên
 * các pha phải xuất hiện đúng thứ tự).
 */
export async function waitSampled(
  page: Page,
  eid: number,
  want: { anims: readonly number[]; facingLeft: boolean },
  from: number,
  timeoutMs: number,
): Promise<number> {
  const handle = await page.waitForFunction(
    ({ key, eid: id, anims, left, from: start }) => {
      const state = (window as unknown as Record<string, unknown>)[key] as SamplerState | undefined;
      if (state === undefined) return false;
      for (let i = start; i < state.records.length; i += 1) {
        const e = state.records[i]?.e.find((x) => x[0] === id);
        if (e !== undefined && anims.includes(e[3]) && ((e[4] & 1) !== 0) === left) return i + 1;
      }
      return false;
    },
    { key: KEY, eid, anims: [...want.anims], left: want.facingLeft, from },
    { polling: 'raf', timeout: timeoutMs },
  );
  const index = (await handle.jsonValue()) as number;
  await handle.dispose();
  return index;
}

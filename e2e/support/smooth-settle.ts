// Chờ cú dừng cuối của bước đi NT1-23 được vẽ xong trên cả hai trang trước khi đóng cửa sổ đo (A-303, A-304): A đứng yên
// trên đất với dự đoán = server = vị trí vẽ (hết offset làm mượt reconcile), rồi B vẽ A đứng yên. B vẽ người khác trễ
// INTERP_DELAY_MS (100 ms), nên lúc A vừa đứng yên B còn vài frame vẽ A đang dừng lại; các frame đó (D-01 (b), (d) của
// B) phải nằm trong cửa sổ đo, không được cắt bỏ. Chỉ đọc `__DW_DEBUG__` (lần đọc rẻ, vài ms), không đổi trạng thái game.
import type { Page } from '@playwright/test';
import type { DwDebugEntity, DwDebugSnapshot } from '../../apps/client/src/game/debug/debug-types';
import { waitForDebug } from './game';
import { sharedGame } from './shared';
import { WAIT } from './sla';

/** Sai số khi so hai vị trí cùng nguồn (vẽ ↔ mẫu server, dự đoán ↔ server), như `waitStanding`. */
const SAME_PX = 0.01;
/**
 * Mẫu server của người khác làm tròn tới pixel (`Math.round`, snapshot-builder của server), còn `self.server` của A làm
 * tròn 2 chữ số thập phân (`round2`): cùng một vị trí, hai giá trị lệch nhau tối đa 0,5 + 0,005 px.
 */
const ROUNDED_PX = 0.51;
/**
 * Hạn chống treo khi chờ B (không phải ngưỡng đo): bình thường B vẽ A đứng yên sau ~100 ms trễ nội suy cộng ≤ 100 ms
 * làm mượt; máy bận thì lâu hơn. Hết hạn thì trả `drawnAtRest: false` để spec báo lỗi mà vẫn giữ số đo.
 */
const B_LIMIT_MS = 10_000;
const POLL_MS = 20;

type DebugWindow = Window & { __DW_DEBUG__?: DwDebugSnapshot | null };

/** Một lần đọc A trên trang B (chỉ các trường cần, để lần đọc nhẹ). */
export interface DrawnOther {
  frame: number;
  renderTick: number;
  /** null khi B không có entity mang eid của A. */
  e: Pick<DwDebugEntity, 'x' | 'y' | 'serverX' | 'serverY' | 'flags' | 'mode'> | null;
}

export interface SettleResult {
  /** `self.server` của A lúc đứng yên. */
  final: { x: number; y: number };
  /** `tick` (ước lượng tick server) của frame A thấy mình đứng yên. */
  restTick: number;
  /** Từ lúc gọi tới khi A đứng yên (ms, đồng hồ tiến trình test). */
  aWaitMs: number;
  /** Từ lúc A đứng yên tới khi B vẽ A đứng yên, hoặc tới hạn chống treo. */
  bWaitMs: number;
  bPolls: number;
  drawnAtRest: boolean;
  /** Lần đọc B cuối cùng (lúc thấy A đứng yên, hoặc lúc hết hạn). */
  lastB: DrawnOther | null;
}

const grounded = (flags: number): boolean => (flags & sharedGame.EntityFlags.GROUNDED) !== 0;
const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

/** A đứng yên trên đất, dự đoán = server và vị trí vẽ = server (bước vẽ cuối của A đã ghi vào số đo). */
function selfAtRest(d: DwDebugSnapshot): boolean {
  const s = d.self;
  if (s === null || d.connection !== 'active' || !grounded(s.flags)) return false;
  const { predicted: p, server: v, render: r } = s;
  return near(p.x, v.x, SAME_PX) && near(p.y, v.y, SAME_PX) && near(r.x, v.x, SAME_PX) && near(r.y, v.y, SAME_PX);
}

function readDrawnOther(page: Page, eid: number): Promise<DrawnOther | null> {
  return page.evaluate((id) => {
    const d = (window as DebugWindow).__DW_DEBUG__;
    if (d === null || d === undefined) return null;
    const e = d.entities.find((x) => x.eid === id);
    const picked =
      e === undefined ? null : { x: e.x, y: e.y, serverX: e.serverX, serverY: e.serverY, flags: e.flags, mode: e.mode };
    return { frame: d.frame, renderTick: d.renderTick, e: picked };
  }, eid);
}

/**
 * B đã vẽ A đứng yên: thời điểm vẽ của B (`renderTick`) đã tới lúc A đứng yên, mẫu server mới nhất của A trên B là vị
 * trí cuối của A, vị trí vẽ trùng mẫu đó (hết nội suy, ngoại suy và offset làm mượt), trên đất, chế độ `interp`/`hold`
 * (entity đứng yên: `hold`, hoặc `interp` giữa hai keyframe cùng vị trí). Frame debug được ghi sau khi máy đo D-01 xử
 * lý frame đó (DebugProbe), nên frame này và mọi frame trước nó đã nằm trong số đo.
 */
function drawnAtRest(o: DrawnOther | null, final: { x: number; y: number }, restTick: number): boolean {
  const e = o?.e ?? null;
  if (o === null || e === null || o.renderTick < restTick) return false;
  if ((e.mode !== 'interp' && e.mode !== 'hold') || !grounded(e.flags)) return false;
  const onSample = near(e.x, e.serverX, SAME_PX) && near(e.y, e.serverY, SAME_PX);
  return onSample && near(e.serverX, final.x, ROUNDED_PX) && near(e.serverY, final.y, ROUNDED_PX);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Chờ A (trang `pageA`) đứng yên rồi chờ B (`pageB`) vẽ A (`eidA`) đứng yên; A không đứng yên trong hạn thì ném lỗi. */
export async function waitDrawnAtRest(pageA: Page, pageB: Page, eidA: number): Promise<SettleResult> {
  const startedAt = Date.now();
  const frameA = await waitForDebug(
    pageA,
    selfAtRest,
    'A đứng yên trên đất, dự đoán = server = vị trí vẽ',
    WAIT.stateMs,
  );
  const server = frameA.self?.server ?? { x: Number.NaN, y: Number.NaN };
  const final = { x: server.x, y: server.y };
  const restTick = frameA.tick;
  const restAt = Date.now();
  const deadline = restAt + B_LIMIT_MS;
  let bPolls = 0;
  for (;;) {
    const lastB = await readDrawnOther(pageB, eidA);
    bPolls += 1;
    const done = drawnAtRest(lastB, final, restTick);
    if (done || Date.now() >= deadline) {
      const aWaitMs = restAt - startedAt;
      return { final, restTick, aWaitMs, bWaitMs: Date.now() - restAt, bPolls, drawnAtRest: done, lastB };
    }
    await sleep(POLL_MS);
  }
}

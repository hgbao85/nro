// Qua portal bằng bàn phím và kiểm cổng D-29 (world-portal, full-flow): giữ phím tới khi server chuyển map, client tải
// map mới, fade-in xong và gate mở; rồi đối chiếu log frame ghi NGAY TRONG TRANG (support/page-socket-log.ts) để chắc
// không có `move:input` nào được gửi từ lúc nhận `map:enter` (reason `portal`) tới ack ok của `map:ready` (WLD-08).
import { expect, type Page } from '@playwright/test';
import type { MapId } from '../../packages/shared/src/map/map-registry';
import { isInWorld, payloadOf, readDebug, readPageSocketOrder, waitForDebug, type DwDebugSnapshot } from './game';
import { isRecord } from './json';
import { WAIT } from './sla';
import type { SocketFrame } from './socket-frames';

/**
 * Giữ phím tới khi đã sang `target`, fade-in xong và gate mở; luôn nhả phím. `timeoutMs` mặc định `WAIT.travelMs`
 * (đứng sát portal); đi bộ cả map thì truyền hạn dài hơn.
 */
export async function crossPortal(
  page: Page,
  key: 'KeyD' | 'KeyA',
  target: MapId,
  timeoutMs: number = WAIT.travelMs,
): Promise<DwDebugSnapshot> {
  const count = (await readDebug(page)).transition.count;
  await page.keyboard.down(key);
  try {
    return await waitForDebug(
      page,
      (d) => d.transition.count > count && d.map?.mapId === target && isInWorld(d),
      `qua portal tới ${target}`,
      timeoutMs,
    );
  } finally {
    await page.keyboard.up(key);
  }
}

/** `fadeInDoneAt − mapEnterAt` của lần chuyển map trong khung debug (NaN nếu thiếu mốc). */
export function transitionMsOf(frame: DwDebugSnapshot): number {
  const t = frame.transition;
  return (t.fadeInDoneAt ?? Number.NaN) - (t.mapEnterAt ?? Number.NaN);
}

function isOkAck(frame: SocketFrame): boolean {
  const res = frame.args[0];
  return isRecord(res) && res.ok === true;
}

/**
 * D-29, WLD-08: theo thứ tự JS của trang (cần `installPageSocketOrder` trước lần mở trang đầu tiên), sau `map:enter`
 * reason `portal` đầu tiên có ack ok của `map:ready`, và không có `move:input` nào được gửi giữa hai frame đó.
 */
export async function expectNoInputUntilReadyAck(page: Page): Promise<void> {
  const order = await readPageSocketOrder(page);
  const enterAt = order.findIndex(
    (f) => f.dir === 'received' && f.event === 'map:enter' && payloadOf(f).reason === 'portal',
  );
  expect(enterAt).toBeGreaterThanOrEqual(0);
  const readyIds = new Set(
    order.filter((f) => f.index > enterAt && f.dir === 'sent' && f.event === 'map:ready').map((f) => f.ackId),
  );
  const ack = order.find((f) => f.index > enterAt && f.type === 'ack' && readyIds.has(f.ackId) && isOkAck(f));
  expect(ack, 'không thấy ack ok của map:ready').toBeDefined();
  const leaked = order.filter(
    (f) => f.index > enterAt && f.index < (ack?.index ?? enterAt) && f.dir === 'sent' && f.event === 'move:input',
  );
  expect(leaked).toEqual([]);
}

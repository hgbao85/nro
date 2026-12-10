// Hai người chơi trong cùng khu (A-314; D-06 "2 trình duyệt" = `localhost` và `127.0.0.1`): A ở context mặc định
// (`baseURL` localhost), B ở context thứ hai có `baseURL` 127.0.0.1 cùng cổng client, viewport 960×540, được fixture
// theo dõi (dọn bằng `pagehide` rồi đóng sau test). Mọi phép kiểm người chơi khác lọc theo nhãn tên của chính spec.
// Đo "≤ 1 s" giữa hai trang bằng mốc Date.now() mà mỗi trang ghi trong log frame của chính nó (support/page-socket-log.ts,
// QA-P1-12), không bằng thời điểm Playwright giao sự kiện frame.
import type { APIRequestContext, Browser, BrowserContext, Page } from '@playwright/test';
import { trackContext } from './fixtures';
import {
  enterWorld,
  entityByName,
  labelOf,
  waitForDebug,
  type DwDebugEntity,
  type EnterWorldOptions,
  type WorldEntry,
} from './game';
import { WAIT } from './sla';
import { despawnEids, spawnedEntities, type SocketFrame, type SocketFrameLog } from './socket-frames';

/**
 * Khung nhìn của context phụ (người quan sát B, C): nhỏ hơn khung 1280×720 của trang chính để bớt việc dựng hình bằng
 * phần mềm khi nhiều trang chạy cùng lúc trên máy bận (QA-P1-12); phép kiểm của B/C không phụ thuộc cỡ khung nhìn.
 */
export const OBSERVER_VIEWPORT = { width: 960, height: 540 } as const;

/** `baseURL` của origin thứ hai: cùng giao thức/cổng với `baseURL` của project, host 127.0.0.1. */
export function secondOriginUrl(baseURL: string | undefined): string {
  const url = new URL(baseURL ?? 'http://localhost:5180');
  url.hostname = '127.0.0.1';
  return url.origin;
}

/** Context mới ở origin 127.0.0.1 (D-06), `OBSERVER_VIEWPORT`, tiếng Việt; fixture dọn và đóng nó sau test. */
export async function openSecondOrigin(browser: Browser, baseURL: string | undefined): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    baseURL: secondOriginUrl(baseURL),
    locale: 'vi-VN',
    viewport: OBSERVER_VIEWPORT,
  });
  return trackContext(ctx);
}

/** Context thứ ba cùng origin localhost (ví dụ đăng nhập cùng tài khoản ở "máy khác"); fixture dọn và đóng nó. */
export async function openSameOrigin(browser: Browser, baseURL: string | undefined): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    ...(baseURL !== undefined ? { baseURL } : {}),
    locale: 'vi-VN',
    viewport: OBSERVER_VIEWPORT,
  });
  return trackContext(ctx);
}

export interface PairOptions {
  a: EnterWorldOptions;
  b: EnterWorldOptions;
  /** Hạn chờ mỗi bên thấy bên kia sau khi cả hai đã vào (mặc định `WAIT.stateMs`). */
  seeTimeoutMs?: number;
}

export interface Pair {
  a: WorldEntry;
  b: WorldEntry;
}

/** Chờ `page` thấy người chơi mang nhãn `label` trong `__DW_DEBUG__.entities`; trả entity đó. */
export async function waitForPartner(
  page: Page,
  label: string,
  timeoutMs: number = WAIT.stateMs,
): Promise<DwDebugEntity> {
  const frame = await waitForDebug(page, (d) => entityByName(d, label) !== undefined, `thấy ${label}`, timeoutMs);
  const partner = entityByName(frame, label);
  if (partner === undefined) throw new Error(`Không thấy ${label}`);
  return partner;
}

/** A vào trước, rồi B; chờ tới khi mỗi bên thấy bên kia theo nhãn tên. */
export async function enterPair(
  pageA: Page,
  pageB: Page,
  request: APIRequestContext,
  options: PairOptions,
): Promise<Pair> {
  const a = await enterWorld(pageA, request, options.a);
  const b = await enterWorld(pageB, request, options.b);
  const timeout = options.seeTimeoutMs ?? WAIT.stateMs;
  await waitForPartner(pageA, labelOf(b), timeout);
  await waitForPartner(pageB, labelOf(a), timeout);
  return { a, b };
}

/** Frame `entity:spawn` đầu tiên (kể từ `fromIndex`) có người chơi mang nhãn `label`, cùng eid của người đó. */
export async function waitSpawnOf(
  log: SocketFrameLog,
  label: string,
  options: { fromIndex?: number; timeoutMs?: number } = {},
): Promise<{ frame: SocketFrame; eid: number }> {
  const frame = await log.waitForReceived(
    'entity:spawn',
    (f) => spawnedEntities(f).some((e) => e.label === label),
    options,
  );
  const found = spawnedEntities(frame).find((e) => e.label === label);
  if (found === undefined) throw new Error(`entity:spawn không có ${label}`);
  return { frame, eid: found.eid };
}

/** Frame `entity:despawn` đầu tiên (kể từ `fromIndex`) chứa `eid`. */
export function waitDespawnOf(
  log: SocketFrameLog,
  eid: number,
  options: { fromIndex?: number; timeoutMs?: number } = {},
): Promise<SocketFrame> {
  return log.waitForReceived('entity:despawn', (f) => despawnEids(f).includes(eid), options);
}

/** Frame `map:ready` ack `{ ok: true }` cuối cùng mà trang nhận (mốc trang đã vào khu, PROTOCOL.md mục 5.8). */
export function lastReadyAck(log: SocketFrameLog): SocketFrame | undefined {
  return lastReadyAckOf(log.frames);
}

/** Như `lastReadyAck` trên một danh sách frame (ví dụ log trong trang, support/page-socket-log.ts). */
export function lastReadyAckOf(frames: readonly SocketFrame[]): SocketFrame | undefined {
  const readyIds = new Set(
    frames.filter((f) => f.dir === 'sent' && f.type === 'event' && f.event === 'map:ready').map((f) => f.ackId),
  );
  const acks = frames.filter((f) => f.type === 'ack' && f.dir === 'received' && readyIds.has(f.ackId));
  const ok = acks.filter((f) => {
    const res = f.args[0];
    return typeof res === 'object' && res !== null && (res as { ok?: unknown }).ok === true;
  });
  return ok[ok.length - 1];
}

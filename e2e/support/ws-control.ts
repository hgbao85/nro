// Điều khiển transport Socket.IO của một trang (A-314; QA-P1-12). Mặc định socket của trang đi THẲNG tới server:
// cài một `routeWebSocket` với mẫu không khớp URL nào, để trang dùng WebSocket giả của Playwright (Socket.IO giữ hàm
// dựng lúc nạp) nhưng mọi socket ở chế độ passthrough, frame không vòng qua tiến trình test (máy bận không làm frame
// tới thành đợt hay trễ nhịp ping; bộ khớp kiểu hàm thì luôn chuyển frame qua tiến trình test). Cắt, chèn frame và log
// làm ngay trong trang (support/page-socket-log.ts: danh sách socket và log frame, mốc của trang). Chỉ kết nối tạo ra
// lúc đang giữ hoặc đang chờ từ chối mới đi qua route thật: khi đó trang gắn tham số `e2e-route=1` vào URL của socket
// `/socket.io/` mới (server bỏ qua tham số lạ) và route chỉ khớp URL có tham số này. Sau `release()` (hoặc khi lần từ
// chối đã phục vụ xong) kết nối mới lại đi thẳng: route chuyển từng frame qua tiến trình test, máy bận làm hàng đợi đó
// dồn lại và kéo các lần nối lại sau quá hạn (QA-P1-12).
// - `cut()`: trang đóng mọi socket /game đang mở hoặc đang nối (gói DISCONNECT không được gửi, server thấy `transport
//   close`, như mất mạng thật), rồi đóng các kết nối đang đi qua route.
// - `hold()` / `release()`: kết nối mới của trang nằm ở CONNECTING (route chưa gọi `connectToServer()`), engine.io chờ
//   gói open; `release()` mới nối tới server. Lần thử bị giữ quá hạn mở engine (3 s ở 4 lần theo mốc của lịch D-55,
//   10 s ở lần khác) thì client bỏ; trong các mốc, mốc kế đã qua nên lần kế bắt đầu ngay và cũng bị giữ (NT1-30: thả
//   ở 5 s thì lần đang giữ nối được ngay, trong grace 10 s). Lần theo mốc cuối bị bỏ lúc 13–13,5 s sau khi mất kết
//   nối, lần kế bắt đầu 12–15 s sau đó: giữ lâu hơn khoảng 13 s (NT1-51 (c), 14 s) thì lúc thả không còn lần nào bị
//   giữ và lần nối được bắt đầu 25–28,5 s sau khi cắt.
// - `refuse()` / `restoreAt(t)` / `restore()` (support/ws-refuse.ts; QA-P1-16): như mạng rớt hẳn (proxy cắt mạng của
//   QA), mọi kết nối mới của trang hỏng ngay: WebSocket bị route đóng trước khi nối tới server, long-polling bị huỷ
//   `connectionrefused`; client nhận `connect_error` không có `data` và chờ lần thử kế theo lịch D-55. Quyết định theo
//   đồng hồ trang; mỗi lần thử ghi ở `refusals()`.
// - `rejectNextConnect(code)`: kết nối kế tiếp do route tự phục vụ như một engine.io tối thiểu (gói open, rồi trả
//   `44/game,{message,data}` cho gói CONNECT của trang); server không bao giờ thấy kết nối đó.
// - `injectToPage(frame)` / `injectToServer(frame)`: trong trang, phát `message` lên socket đang mở / gửi frame thô qua
//   socket đang mở.
// `page.route` cho long-polling: chặn khi đang giữ, đang chờ từ chối hoặc XHR mang dấu từ chối (client không lách qua
// transport khác). Gói `pagehide` của trang (fixture dọn) đi qua bình thường vì trang vẫn sống.
import type { Page, WebSocketRoute } from '@playwright/test';
import { beforeCleanLeave } from './fixtures';
import { installPageSocketOrder, readPageSocketOrder } from './page-socket-log';
import type { SocketFrame } from './socket-frames';
import { installRouteMark, pageSockets, ROUTED_SOCKET_IO, setRouteFlag, waitOpenSocket } from './ws-page';
import { createRefusal, installRefuseMark, type RefuseControl } from './ws-refuse';

/** 'forwarded' đi qua route tới server thật; 'mock' do route tự phục vụ (`rejectNextConnect`); 'dropped' trang gửi khi
 * chân server đã đóng. */
export type WsVia = 'forwarded' | 'mock' | 'dropped';

/** Frame của một kết nối ĐI QUA ROUTE (lúc giữ hoặc từ chối); kết nối passthrough nằm trong log của trang. */
export interface WsLogEntry {
  /** Date.now() của tiến trình test. */
  readonly at: number;
  /** Số thứ tự kết nối đi qua route (1, 2, …). */
  readonly conn: number;
  /** 'sent' = trang → server, 'received' = server → trang. */
  readonly dir: 'sent' | 'received';
  readonly data: string;
  readonly via: WsVia;
}

export interface CutResult {
  /** Date.now() của tiến trình test lúc bắt đầu cắt. */
  at: number;
  /** performance.now() của trang ngay trước khi đóng socket (mốc so với log trong trang). */
  pageAt: number;
  /** Số kết nối đã đóng (trong trang + qua route). */
  legs: number;
}

export interface WsControl extends RefuseControl {
  /** Frame của các kết nối đi qua route (giữ / từ chối). */
  readonly routed: readonly WsLogEntry[];
  readonly polling: { readonly allowed: number; readonly aborted: number };
  readonly isHeld: boolean;
  cut(): Promise<CutResult>;
  hold(): void;
  release(): void;
  rejectNextConnect(code: string): void;
  /** Số socket nhận frame. */
  injectToPage(frame: string): Promise<number>;
  /** Gửi `frame` `times` lần liền trong một lượt chạy JS của trang. */
  injectToServer(frame: string, times?: number): Promise<number>;
  /** Log frame /game của trang, mốc performance.now() của trang (gồm frame chèn vào trang). */
  pageFrames(): Promise<SocketFrame[]>;
  dispose(): Promise<void>;
}

interface Leg {
  readonly conn: number;
  readonly ws: WebSocketRoute;
  server: WebSocketRoute | null;
  pageClosed: boolean;
  serverClosed: boolean;
  wake: (() => void) | null;
}

/** Mẫu không bao giờ khớp: chỉ để cài WebSocket giả ở chế độ passthrough (mẫu thật: `ROUTED_SOCKET_IO`). */
const NEVER_MATCH = '**/__e2e-no-websocket-route__';

const OPEN_PACKET = `0${JSON.stringify({
  sid: 'mock',
  upgrades: [],
  pingInterval: 25_000,
  pingTimeout: 20_000,
  maxPayload: 1_000_000,
})}`;

function textOf(message: string | Buffer): string {
  return typeof message === 'string' ? message : message.toString('utf8');
}

function closeOptions(code: number | undefined, reason: string | undefined): { code?: number; reason?: string } {
  return { ...(code !== undefined ? { code } : {}), ...(reason !== undefined ? { reason } : {}) };
}

/** Cài TRƯỚC lần `goto` đầu tiên của trang. Fixture gọi `dispose()` trước khi dọn trang. */
export async function installWsControl(page: Page): Promise<WsControl> {
  // Mẫu không khớp URL nào: cài WebSocket giả của Playwright trước khi trang nạp, mọi socket ở chế độ passthrough. Cài
  // TRƯỚC log trong trang để bộ bọc `send` của log nằm trên lớp giả (thấy cả frame của kết nối đi qua route).
  await page.routeWebSocket(NEVER_MATCH, () => undefined);
  await installRouteMark(page);
  await installRefuseMark(page);
  await installPageSocketOrder(page);
  const routed: WsLogEntry[] = [];
  const legs = new Set<Leg>();
  const rejects: string[] = [];
  const pollingStats = { allowed: 0, aborted: 0 };
  let held = false;
  let seq = 0;
  const refusal = createRefusal(page, () => ensureRoute());

  const record = (conn: number, dir: 'sent' | 'received', data: string, via: WsVia): void => {
    routed.push({ at: Date.now(), conn, dir, data, via });
  };

  const connect = (leg: Leg): void => {
    const server = leg.ws.connectToServer();
    leg.server = server;
    server.onMessage((message) => {
      const data = textOf(message);
      record(leg.conn, 'received', data, 'forwarded');
      if (!leg.pageClosed) leg.ws.send(data);
    });
    server.onClose((code, reason) => {
      leg.serverClosed = true;
      legs.delete(leg);
      if (leg.pageClosed) return;
      leg.pageClosed = true;
      void leg.ws.close(closeOptions(code, reason));
    });
  };

  const serveReject = (ws: WebSocketRoute, conn: number, code: string): void => {
    let closed = false;
    ws.onMessage((message) => {
      const data = textOf(message);
      record(conn, 'sent', data, 'mock');
      if (!data.startsWith('40/game') || closed) return;
      const reply = `44/game,${JSON.stringify({ message: code, data: { code, message: code } })}`;
      record(conn, 'received', reply, 'mock');
      ws.send(reply);
    });
    ws.onClose(() => {
      closed = true;
    });
    record(conn, 'received', OPEN_PACKET, 'mock');
    ws.send(OPEN_PACKET);
  };

  /** Kết nối mới của trang có cần đi qua route không (đang giữ hoặc còn lần từ chối chờ phục vụ). */
  const wantRoute = (): boolean => held || rejects.length > 0;

  const attach = async (ws: WebSocketRoute): Promise<void> => {
    if (await refusal.closeIfRefused(ws)) return; // chế độ từ chối: không tiêu lần từ chối mã, không bị giữ
    seq += 1;
    const conn = seq;
    const reject = rejects.shift();
    if (reject !== undefined) {
      if (!wantRoute()) void setRouteFlag(page, false);
      serveReject(ws, conn, reject);
      return;
    }
    const leg: Leg = { conn, ws, server: null, pageClosed: false, serverClosed: false, wake: null };
    legs.add(leg);
    ws.onMessage((message) => {
      const data = textOf(message);
      const live = leg.server !== null && !leg.serverClosed;
      record(conn, 'sent', data, live ? 'forwarded' : 'dropped');
      if (live) leg.server?.send(data);
    });
    ws.onClose(() => {
      leg.pageClosed = true;
      leg.wake?.();
      legs.delete(leg);
      if (leg.server === null || leg.serverClosed) return;
      leg.serverClosed = true;
      void leg.server.close(); // không chuyển mã đóng của trang: WebSocket gốc chỉ nhận 1000 hoặc 3000–4999
    });
    if (held) await new Promise<void>((resolve) => (leg.wake = resolve));
    leg.wake = null;
    if (!leg.pageClosed) connect(leg);
  };

  let routeInstalled = false;
  const ensureRoute = async (): Promise<void> => {
    if (routeInstalled) return;
    routeInstalled = true;
    await page.routeWebSocket(ROUTED_SOCKET_IO, attach);
  };
  await page.route('**/socket.io/**', async (route) => {
    if (await refusal.abortIfRefused(route)) return;
    const polling = new URL(route.request().url()).searchParams.get('transport') === 'polling';
    if (polling && wantRoute()) {
      pollingStats.aborted += 1;
      await route.abort('connectionrefused');
    } else {
      if (polling) pollingStats.allowed += 1;
      await route.continue();
    }
  });

  const control: WsControl = {
    routed,
    polling: pollingStats,
    refuse: refusal.refuse,
    restoreAt: refusal.restoreAt,
    restore: refusal.restore,
    refusals: refusal.refusals,
    get isHeld() {
      return held;
    },
    async cut() {
      const at = Date.now();
      if (wantRoute()) {
        // Trước khi trang tạo socket nối lại: route đã cài và socket mới mang tham số đánh dấu.
        await ensureRoute();
        await setRouteFlag(page, true);
      }
      const inPage = await pageSockets(page, 'close');
      const open = [...legs];
      for (const leg of open) {
        if (leg.server !== null && !leg.serverClosed) {
          leg.serverClosed = true;
          await leg.server.close();
        }
        legs.delete(leg);
        if (leg.pageClosed) continue;
        leg.pageClosed = true;
        leg.wake?.();
        await leg.ws.close();
      }
      return { at, pageAt: inPage.t, legs: inPage.n + open.length };
    },
    hold() {
      held = true;
    },
    release() {
      held = false;
      if (!wantRoute()) void setRouteFlag(page, false);
      for (const leg of legs) leg.wake?.();
    },
    rejectNextConnect(code) {
      rejects.push(code);
    },
    async injectToPage(frame) {
      await waitOpenSocket(page);
      const { n } = await pageSockets(page, 'inject-page', frame);
      if (n === 0) throw new Error('ws-control: không có socket nào đang mở để chèn frame vào trang');
      return n;
    },
    async injectToServer(frame, times = 1) {
      await waitOpenSocket(page);
      const { n } = await pageSockets(page, 'inject-server', frame, times);
      if (n === 0) throw new Error('ws-control: không có socket nào đang mở để gửi frame tới server');
      return n;
    },
    pageFrames: () => readPageSocketOrder(page, 'page'),
    async dispose() {
      held = false;
      rejects.length = 0;
      await refusal.dispose();
      await setRouteFlag(page, false);
      for (const leg of [...legs]) {
        if (leg.server !== null || leg.pageClosed) continue;
        leg.pageClosed = true;
        leg.wake?.();
        legs.delete(leg);
        await leg.ws.close().catch(() => undefined);
      }
    },
  };
  beforeCleanLeave(() => control.dispose());
  return control;
}

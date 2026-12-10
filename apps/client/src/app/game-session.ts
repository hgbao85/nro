// Gốc ghép nối của một phiên chơi (C3.3), chỉ nạp bằng `import('./game-session')` ở màn Game nên socket.io-client
// không vào bundle đăng nhập. Nối GameSocket với auth, đồng hồ, vòng ping, store HUD/thông báo/cài đặt/chat và bridge
// React ↔ Phaser; dữ liệu tần suất cao (snapshot, entity) đi thẳng từ socket vào game, không qua đây.
// `close(reason)` chỉ đóng socket (đăng xuất lỗi vẫn bấm Thử lại được); `dispose()` khi rời màn Game gỡ mọi đăng ký.
import { isMapId } from '@dw/shared';
import { gameEvents } from '../game/bridge/game-events';
import type { GameDeps, GameFatal, ViewportSize } from '../game/game-types';
import { format } from '../i18n/format';
import { vi } from '../i18n/vi';
import { inputState } from '../input/input-state';
import { authClient } from '../net/clients';
import { ClockSync, type ClockReadout } from '../net/clock-sync';
import type { ClosableConnection } from '../net/game-connection-registry';
import { GameSocket } from '../net/game-socket';
import type { ChatSender, CloseReason, ConnectionState, GameSocketPort, Timers } from '../net/game-socket-types';
import { PingLoop } from '../net/ping-loop';
import { handleRefreshFailure } from '../net/refresh-failure';
import { createGameIo } from '../net/socket-factory';
import { chatStore } from '../state/chat-store';
import { hudStore } from '../state/hud-store';
import { sessionStore } from '../state/session-store';
import { readGameSettings, settingsStore, type SettingsState } from '../state/settings-store';
import { systemNoticeStore } from '../state/system-notice-store';
import { CLIENT_VERSION } from './client-version';
import { routeGameExit } from './game-exit';
import { wireChat } from './game-session-chat';
import { clearVersionReloadFlag, reloadOnceForNewVersion } from './version-reload';

/** Phần màn Game (React) cần: Thử lại (khung lỗi, lớp phủ mất kết nối) và gửi chat. */
export interface GameSessionView extends ChatSender {
  retryNow(): void;
}

export interface GameSession extends ClosableConnection, GameSessionView {
  connect(): void;
  /** Rời màn Game: đóng socket, dừng ping, gỡ mọi đăng ký và listener trang. Gọi nhiều lần vô hại. */
  dispose(): void;
  gameDeps(viewport: ViewportSize): GameDeps;
  /** pagehide → ngắt ngay (D-26); pageshow từ bfcache → nối lại. Trả hàm gỡ. */
  attachPageLifecycle(win: Window): () => void;
  readonly socket: GameSocketPort;
  readonly clock: ClockReadout;
}

/** Trạng thái có vòng ping chạy (sau welcome); các trạng thái khác dừng ping. */
const PINGING_STATES: ReadonlySet<ConnectionState> = new Set(['connecting', 'loading-map', 'active']);

const browserTimers: Timers = {
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

const now = (): number => performance.now();

const settingsEvent = (s: SettingsState) => ({
  musicVolume: s.musicVolume,
  sfxVolume: s.sfxVolume,
  showNames: s.showNames,
  controlMode: s.controlMode,
});

export function createGameSession(opts: { characterId: string }): GameSession {
  const hud = () => hudStore.getState();
  const clock = new ClockSync();
  const socket = new GameSocket({
    characterId: opts.characterId,
    clientVersion: CLIENT_VERSION,
    createSocket: createGameIo,
    auth: {
      getAccessToken: (o) => authClient.getAccessToken(o),
      refresh: () => authClient.refresh(),
      clearAccessToken: () => authClient.clearAccessToken(),
    },
    onRefreshFailure: handleRefreshFailure,
    onVersionMismatch: () => reloadOnceForNewVersion('handshake'),
    onWelcome: (p) => {
      clearVersionReloadFlag('handshake'); // handshake đã đạt: lần nâng bản sau lại được tự tải lại (A-183)
      clock.resetWithWelcome(p, now());
      hud().setPing(null);
      pingLoop.start();
      hud().setSelf(p.you);
      chatStore.getState().setLimits(p.limits);
    },
    onExit: routeGameExit,
    onServerShutdownKick: () => hud().setLossCause('server-restart'),
    timers: browserTimers,
    random: Math.random,
    now,
    devValidate: import.meta.env.DEV,
  });
  const pingLoop = new PingLoop((clientTime) => socket.sendPing(clientTime), browserTimers, now);

  const subscriptions: Array<() => void> = [
    socket.on('time:pong', (p) => {
      if (clock.onPong(p, now())) hud().setPing(clock.pingMs());
    }),
    socket.on('player:stats', (p) => hud().setStats(p)),
    socket.on('entity:update', (p) => {
      if (p.eid === hud().self?.eid && typeof p.level === 'number') hud().setLevel(p.level);
    }),
    socket.on('map:enter', (p) => {
      if (isMapId(p.mapId)) hud().setMap(p.mapId, p.instanceId);
    }),
    // `now` của toast là Date.now() (cùng đồng hồ với `prune` ở features/system-notice).
    socket.on('system:notice', (p) => systemNoticeStore.getState().push(p, Date.now())),
    socket.onConnectionChange((state, attempt) => {
      hud().setConnection(state, attempt, now());
      if (!PINGING_STATES.has(state)) pingLoop.stop();
    }),
    // Tab bị xoá phiên (đăng xuất, mất phiên, đổi tài khoản D-27): đóng ngay, đồng bộ, không gửi thêm move:input.
    sessionStore.subscribe((s, prev) => {
      if (prev.tabAccountId !== null && s.tabAccountId === null) socket.close('account-cleared');
    }),
    settingsStore.subscribe((s, prev) => {
      const changed =
        s.musicVolume !== prev.musicVolume ||
        s.sfxVolume !== prev.sfxVolume ||
        s.showNames !== prev.showNames ||
        s.controlMode !== prev.controlMode;
      if (changed) gameEvents.emit('ui:settings', settingsEvent(s));
    }),
    // Cửa sổ HUD mở → khoá phím di chuyển; đóng → mở lại ngay (A-224).
    hudStore.subscribe((s, prev) => {
      if (s.openWindow !== prev.openWindow) {
        gameEvents.emit('ui:keyboard-capture', { source: 'window', captured: s.openWindow !== null });
      }
    }),
    gameEvents.on('scene:transition', ({ phase }) => {
      if (phase === 'done') hud().setWorldShown(true);
    }),
    // Dựng xong một map có version khớp: xoá cờ tải lại nguồn 'map' (A-223).
    gameEvents.on('scene:map-ready', () => clearVersionReloadFlag('map')),
    wireChat(socket, hudStore, chatStore, gameEvents),
  ];

  const onFatal = (f: GameFatal): void => {
    if (f.kind === 'map-version-mismatch') {
      if (reloadOnceForNewVersion('map')) return; // trang đang tải lại
      hud().setFatal({ kind: 'version' });
    } else {
      hud().setFatal({ kind: 'map-load' });
    }
    socket.close('leave'); // không chơi được nữa: server gỡ entity ngay thay vì giữ nhân vật đứng im
  };

  let disposed = false;
  let detachPage: (() => void) | null = null;

  return {
    socket,
    clock,
    connect: () => socket.connect(),
    retryNow: () => {
      hud().setFatal(null);
      socket.retryNow();
    },
    sendChat: (text) => socket.sendChat(text),
    gameDeps: (viewport) => ({
      socket,
      clock,
      input: inputState,
      text: { nameplate: (name, level) => format(vi.game.nameplate, { player: name, level }) },
      hooks: { onFatal },
      viewport,
      settings: readGameSettings(),
    }),
    attachPageLifecycle: (win) => {
      const onPageHide = (): void => socket.suspendForPageHide();
      const onPageShow = (e: PageTransitionEvent): void => {
        if (e.persisted) socket.resumeAfterPageShow();
      };
      win.addEventListener('pagehide', onPageHide);
      win.addEventListener('pageshow', onPageShow);
      const detach = (): void => {
        win.removeEventListener('pagehide', onPageHide);
        win.removeEventListener('pageshow', onPageShow);
      };
      detachPage = detach;
      return detach;
    },
    close: (reason: CloseReason) => {
      socket.close(reason);
      pingLoop.stop();
    },
    dispose: () => {
      socket.close('leave');
      pingLoop.stop();
      if (disposed) return;
      disposed = true;
      for (const off of subscriptions) off();
      detachPage?.();
    },
  };
}

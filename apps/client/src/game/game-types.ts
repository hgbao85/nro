// Kiểu giao tiếp giữa app/ (gốc ghép nối) và game/ (Phaser). game/ chỉ nhận kiểu từ net/ (`import type`), không
// import runtime của net/, không import i18n/: chuỗi hiển thị (nameplate) do app/ truyền vào qua `GameText` (C0).
import type { InputState } from '../input/input-state';
import type { ClockReadout, RenderClockInput } from '../net/clock-sync';
import type { GameSocketPort } from '../net/game-socket-types';
import type { SettingsState } from '../state/settings-store';

/** Đồng hồ của phiên (một ClockSync): game đọc; chỉ đường áp dụng snapshot (WorldFeed) ghi nhận và bỏ neo (D-54). */
export type GameClock = ClockReadout & RenderClockInput;

export interface ViewportSize {
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  landscape: boolean;
}

/** Chuỗi hiển thị trong Phaser, app/ dịch bằng `vi` rồi truyền vào. */
export interface GameText {
  nameplate(name: string, level: number): string;
}

export type GameFatal = { kind: 'map-version-mismatch'; mapId: string } | { kind: 'map-load-failed'; mapId: string };

export interface GameHooks {
  onFatal(f: GameFatal): void;
}

export interface GameDeps {
  readonly socket: GameSocketPort;
  readonly clock: GameClock;
  readonly input: InputState;
  readonly text: GameText;
  readonly hooks: GameHooks;
  readonly viewport: ViewportSize;
  readonly settings: Pick<SettingsState, 'musicVolume' | 'sfxVolume' | 'showNames'>;
}

export interface GameHandle {
  destroy(): void;
}

// Event bus có kiểu React ↔ Phaser (ARCHITECTURE.md mục 6.3): đăng ký, huỷ đăng ký, phát theo thứ tự, clear.
import { describe, expect, it } from 'vitest';
import { gameEvents, TypedEventBus, type GameEventMap } from './game-events';

describe('TypedEventBus', () => {
  it('phát tới mọi handler của đúng event theo thứ tự đăng ký; event khác không nhận', () => {
    const bus = new TypedEventBus<GameEventMap>();
    const calls: string[] = [];
    bus.on('ui:sfx', (p) => calls.push(`a:${p.key}`));
    bus.on('ui:sfx', (p) => calls.push(`b:${p.key}`));
    bus.on('scene:transition', (p) => calls.push(`t:${p.phase}`));
    bus.emit('ui:sfx', { key: 'sfx_ui_click' });
    expect(calls).toEqual(['a:sfx_ui_click', 'b:sfx_ui_click']);
  });

  it('hàm huỷ đăng ký chỉ gỡ đúng handler đó, gọi nhiều lần không lỗi', () => {
    const bus = new TypedEventBus<GameEventMap>();
    const seen: number[] = [];
    const off = bus.on('ui:viewport', (p) => seen.push(p.cssWidth));
    bus.on('ui:viewport', (p) => seen.push(-p.cssWidth));
    off();
    off();
    bus.emit('ui:viewport', { cssWidth: 740, cssHeight: 360, landscape: true, dpr: 2 });
    expect(seen).toEqual([-740]);
  });

  it('handler tự huỷ trong lúc phát không làm hỏng vòng phát', () => {
    const bus = new TypedEventBus<GameEventMap>();
    const seen: string[] = [];
    const off = bus.on('ui:keyboard-capture', () => {
      seen.push('once');
      off();
    });
    bus.on('ui:keyboard-capture', (p) => seen.push(`${p.source}:${String(p.captured)}`));
    bus.emit('ui:keyboard-capture', { source: 'window', captured: true });
    bus.emit('ui:keyboard-capture', { source: 'window', captured: false });
    expect(seen).toEqual(['once', 'window:true', 'window:false']);
  });

  it('clear() bỏ mọi handler; phát khi chưa ai đăng ký không lỗi', () => {
    const bus = new TypedEventBus<GameEventMap>();
    let n = 0;
    bus.on('minimap:update', () => (n += 1));
    bus.clear();
    bus.emit('minimap:update', { self: { x: 1, y: 2 }, others: [], portals: [], mapWidth: 10, mapHeight: 10 });
    expect(n).toBe(0);
    expect(() => bus.emit('scene:map-ready', { mapId: 'dawn_village', instanceId: 'dawn_village:1' })).not.toThrow();
  });

  it('gameEvents là một bus dùng chung', () => {
    const got: string[] = [];
    const off = gameEvents.on('scene:map-loading', (p) => got.push(`${p.mapId}:${p.progress}`));
    gameEvents.emit('scene:map-loading', { mapId: 'windy_meadow', progress: 0.3 });
    off();
    gameEvents.emit('scene:map-loading', { mapId: 'windy_meadow', progress: 1 });
    expect(got).toEqual(['windy_meadow:0.3']);
  });
});

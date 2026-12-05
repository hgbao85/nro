// Máy trạng thái chuyển map (C5.4, ARCHITECTURE.md mục 6.5, D-29, D-36): đăng nhập, portal, respawn, resume,
// huỷ lượt cũ, lệch version, thời điểm đo, thả tài nguyên chỉ sau khi hiện.
import { describe, expect, it } from 'vitest';
import { MapLoadError } from './map-data-loader';
import { atDawnShown, enter, flush, harness, loadedMap } from './testing/map-transition-harness';

describe('MapTransition', () => {
  it('đăng nhập: đang phủ sẵn → không fade-out; map:ready chỉ sau khi dựng; hiện sau ack VÀ snapshot', async () => {
    const h = harness();
    h.tr.onMapEnter(enter('dawn_village', 'login'));
    expect(h.view.calls).not.toContain('fadeOut');
    expect(h.tr.phase).toBe('loading');
    expect(h.events).toEqual(['transition:loading']);
    expect(h.sent).toEqual([]);
    h.tick(120);
    h.loads.get('dawn_village')?.resolve(loadedMap('dawn_village'));
    await flush();
    expect(h.log).toEqual([
      'frozen:true',
      'load:dawn_village',
      'acquire:dawn_village',
      'build:dawn_village',
      'place:400,512,false',
      'built:dawn_village:login',
      'frozen:false',
      'ready',
    ]);
    expect(h.sent).toEqual(['dawn_village|dawn_village:1']);
    expect(h.tr.phase).toBe('awaiting-ack');
    h.tick(30);
    h.tr.onGameplayOpen();
    expect(h.tr.phase).toBe('awaiting-snapshot');
    expect(h.view.calls).not.toContain('fadeIn');
    h.tick(20);
    h.tr.onSnapshot();
    await flush();
    expect(h.view.calls).toContain('fadeIn');
    expect(h.tr.phase).toBe('shown');
    expect(h.events).toEqual(['transition:loading', 'map-ready:dawn_village', 'transition:fade-in', 'transition:done']);
    expect(h.log.at(-1)).toBe('flush');
    const tm = h.tr.timings;
    expect(tm).toEqual({ mapEnterAt: 0, readyAckAt: 150, fadeInDoneAt: 170, loadMs: 120, buildMs: 0 });
    expect(h.tr.count).toBe(1);
    expect(h.tr.currentMapId).toBe('dawn_village');
  });

  it.each([
    ['ack trước, snapshot sau', ['ack', 'snap']],
    ['snapshot trước, ack sau', ['snap', 'ack']],
  ])('portal (%s): fade-out song song tải, dựng rồi mới map:ready, hiện khi đủ cả hai', async (_name, order) => {
    const h = harness();
    await atDawnShown(h);
    h.view.auto = false;
    h.tr.onMapEnter(enter('windy_meadow', 'portal', 2));
    expect(h.view.calls).toEqual(['progress:0', 'fadeOut']);
    expect(h.events).toEqual(['transition:fade-out']);
    expect(h.tr.phase).toBe('covering');
    expect(h.log).toEqual(['frozen:true', 'load:windy_meadow']);
    h.view.finishOut();
    await flush();
    expect(h.tr.phase).toBe('loading');
    expect(h.sent).toHaveLength(1); // chỉ lượt đăng nhập trước đó
    h.loads.get('windy_meadow')?.resolve(loadedMap('windy_meadow'));
    await flush();
    expect(h.log).toContain('scheduleRelease:dawn_village');
    expect(h.log.indexOf('build:windy_meadow')).toBeLessThan(h.log.indexOf('ready'));
    expect(h.sent.at(-1)).toBe('windy_meadow|windy_meadow:2');
    for (const step of order) {
      expect(h.view.calls).not.toContain('fadeIn');
      if (step === 'ack') h.tr.onGameplayOpen();
      else h.tr.onSnapshot();
    }
    await flush();
    expect(h.view.calls).toContain('fadeIn');
    expect(h.log).not.toContain('flush');
    h.view.finishIn();
    await flush();
    expect(h.log.at(-1)).toBe('flush');
    expect(h.events).toEqual([
      'transition:fade-out',
      'transition:loading',
      'map-ready:windy_meadow',
      'transition:fade-in',
      'transition:done',
    ]);
  });

  it('respawn cùng map: không tải, không dựng lại, fade-out và fade-in', async () => {
    const h = harness();
    await atDawnShown(h);
    h.view.covered = false;
    h.tr.onMapEnter({ ...enter('dawn_village', 'respawn'), spawn: { x: 336, y: 640, facing: 'left' } });
    await flush();
    expect(h.log).toEqual([
      'frozen:true',
      'keep',
      'place:336,640,true',
      'built:dawn_village:respawn',
      'frozen:false',
      'ready',
    ]);
    expect(h.view.calls).toContain('fadeOut');
    h.tr.onGameplayOpen();
    h.tr.onSnapshot();
    await flush();
    expect(h.view.calls).toContain('fadeIn');
    expect(h.tr.count).toBe(2);
  });

  it('resume cùng map: không fade; fadeInDoneAt = lúc có snapshot đầu', async () => {
    const h = harness();
    await atDawnShown(h);
    h.view.covered = false;
    h.tick(1000);
    h.tr.onMapEnter(enter('dawn_village', 'resume'));
    await flush();
    expect(h.log).toContain('keep');
    expect(h.events).toEqual(['map-ready:dawn_village']);
    h.tick(40);
    h.tr.onSnapshot();
    h.tick(25);
    h.tr.onGameplayOpen();
    await flush();
    expect(h.view.calls.filter((c) => c.startsWith('fade'))).toEqual([]);
    expect(h.tr.timings.fadeInDoneAt).toBe(1040);
    expect(h.tr.timings.readyAckAt).toBe(1065);
    expect(h.events.at(-1)).toBe('transition:done');
  });

  it('map:enter mới trong lúc tải huỷ lượt cũ: tín hiệu abort, kết quả cũ bị bỏ', async () => {
    const h = harness();
    await atDawnShown(h);
    h.tr.onMapEnter(enter('windy_meadow', 'portal'));
    h.tr.onMapEnter(enter('windy_meadow', 'portal', 3));
    expect(h.signals[1]?.aborted).toBe(true);
    h.loads.get('windy_meadow')?.resolve(loadedMap('windy_meadow'));
    await flush();
    expect(h.sent.at(-1)).toBe('windy_meadow|windy_meadow:3');
    expect(h.log.filter((l) => l === 'build:windy_meadow')).toHaveLength(1);
    expect(h.tr.count).toBe(3);
  });

  it('lệch version: onFatal, không dựng, không gửi map:ready', async () => {
    const h = harness();
    h.tr.onMapEnter(enter('dawn_village', 'login', 1, 2));
    h.loads.get('dawn_village')?.resolve(loadedMap('dawn_village', 1));
    await flush();
    expect(h.fatals).toEqual([{ kind: 'map-version-mismatch', mapId: 'dawn_village' }]);
    expect(h.sent).toEqual([]);
    expect(h.log).not.toContain('build:dawn_village');
    expect(h.log).not.toContain('acquire:dawn_village');
  });

  it('map lạ hoặc tải lỗi: onFatal map-load-failed, không map:ready', async () => {
    const h = harness();
    h.tr.onMapEnter(enter('nowhere', 'login'));
    expect(h.fatals).toEqual([{ kind: 'map-load-failed', mapId: 'nowhere' }]);
    h.tr.onMapEnter(enter('windy_meadow', 'login'));
    h.loads.get('windy_meadow')?.reject(new MapLoadError('windy_meadow', 'HTTP 404'));
    await flush();
    expect(h.fatals.at(-1)).toEqual({ kind: 'map-load-failed', mapId: 'windy_meadow' });
    expect(h.sent).toEqual([]);
  });

  it('A → B → A trước khi hiện: giữ/thả cân bằng, chỉ thả sau lần hiện cuối', async () => {
    const h = harness();
    await atDawnShown(h);
    h.tr.onMapEnter(enter('windy_meadow', 'portal'));
    h.loads.get('windy_meadow')?.resolve(loadedMap('windy_meadow'));
    await flush();
    h.tr.onMapEnter(enter('dawn_village', 'portal'));
    h.loads.get('dawn_village')?.resolve(loadedMap('dawn_village'));
    await flush();
    h.tr.onGameplayOpen();
    h.tr.onSnapshot();
    await flush();
    const acquires = h.log.filter((l) => l.startsWith('acquire:'));
    const releases = h.log.filter((l) => l.startsWith('scheduleRelease:'));
    expect(acquires).toEqual(['acquire:windy_meadow', 'acquire:dawn_village']);
    expect(releases).toEqual(['scheduleRelease:dawn_village', 'scheduleRelease:windy_meadow']);
    expect(h.log.filter((l) => l === 'flush')).toHaveLength(1);
    expect(h.log.at(-1)).toBe('flush');
  });

  it('map:enter mới trong lúc fade-in: lượt cũ không thả tài nguyên', async () => {
    const h = harness();
    await atDawnShown(h);
    h.view.auto = false;
    h.view.covered = true;
    h.tr.onMapEnter(enter('windy_meadow', 'portal'));
    h.loads.get('windy_meadow')?.resolve(loadedMap('windy_meadow'));
    await flush();
    h.tr.onGameplayOpen();
    h.tr.onSnapshot();
    await flush();
    expect(h.tr.phase).toBe('revealing');
    h.tr.onMapEnter(enter('windy_meadow', 'respawn'));
    h.view.finishIn();
    h.view.finishOut();
    await flush();
    expect(h.log).not.toContain('flush');
  });

  it('thời điểm đo tăng dần: mapEnterAt ≤ readyAckAt ≤ fadeInDoneAt; loadMs, buildMs là số', async () => {
    const h = harness();
    h.tr.onMapEnter(enter('dawn_village', 'login'));
    h.tick(300);
    h.loads.get('dawn_village')?.resolve(loadedMap('dawn_village'));
    await flush();
    h.tick(10);
    h.tr.onSnapshot();
    h.tick(10);
    h.tr.onGameplayOpen();
    await flush();
    const { mapEnterAt, readyAckAt, fadeInDoneAt, loadMs, buildMs } = h.tr.timings;
    expect(mapEnterAt).not.toBeNull();
    expect(readyAckAt ?? -1).toBeGreaterThanOrEqual(mapEnterAt ?? 0);
    expect(fadeInDoneAt ?? -1).toBeGreaterThanOrEqual(readyAckAt ?? 0);
    expect(loadMs).toBe(300);
    expect(typeof buildMs).toBe('number');
  });
});

// Tải lười `.tmj` (NT1-20, C5.4): URL theo manifest, thử tối đa 3 lần cách 1 s, parse lỗi → MapLoadError,
// huỷ được, dữ liệu giữ trong bộ nhớ khi còn tham chiếu.
import dawnVillageRaw from '@dw/shared/content/maps/dawn_village.tmj?raw';
import type { MapId } from '@dw/shared';
import { describe, expect, it } from 'vitest';
import { MAP_ASSET_MANIFEST } from '../assets/map-asset-manifest';
import { TMJ_FETCH_ATTEMPTS, TMJ_FETCH_RETRY_MS } from '../game-constants';
import { MapDataLoader, MapLoadError, type FetchLike } from './map-data-loader';

type Reply = { ok: true; json: unknown } | { ok: false; status: number } | { throws: string };

function setup(replies: Reply[]) {
  const urls: string[] = [];
  const sleeps: number[] = [];
  const fetchFn: FetchLike = (url) => {
    urls.push(url);
    const r = replies.shift() ?? { throws: 'no reply' };
    if ('throws' in r) return Promise.reject(new TypeError(r.throws));
    if (!r.ok) return Promise.resolve({ ok: false, status: r.status, json: () => Promise.resolve(null) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(r.json) });
  };
  const loader = new MapDataLoader({
    fetch: fetchFn,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
  });
  return { loader, urls, sleeps };
}

const dawnJson = (): unknown => JSON.parse(dawnVillageRaw) as unknown;
const signal = (): AbortSignal => new AbortController().signal;

describe('MapDataLoader', () => {
  it('tải đúng URL của manifest, parse ra map, lưới va chạm và version', async () => {
    const { loader, urls } = setup([{ ok: true, json: dawnJson() }]);
    const map = await loader.load('dawn_village', signal());
    expect(urls).toEqual([MAP_ASSET_MANIFEST.dawn_village.tilemapUrl]);
    expect(map.mapId).toBe('dawn_village');
    expect(map.version).toBe(map.parsed.properties.version);
    expect(map.grid.widthPx).toBe(map.parsed.widthPx);
    expect(map.grid.heightPx).toBe(map.parsed.heightPx);
    expect(map.tiled).toEqual(dawnJson());
  });

  it(`lỗi mạng/HTTP: thử lại tới ${TMJ_FETCH_ATTEMPTS} lần, cách ${TMJ_FETCH_RETRY_MS} ms`, async () => {
    const ok = setup([{ throws: 'network' }, { ok: false, status: 503 }, { ok: true, json: dawnJson() }]);
    const map = await ok.loader.load('dawn_village', signal());
    expect(map.mapId).toBe('dawn_village');
    expect(ok.urls).toHaveLength(3);
    expect(ok.sleeps).toEqual([TMJ_FETCH_RETRY_MS, TMJ_FETCH_RETRY_MS]);

    const fail = setup([{ throws: 'a' }, { throws: 'b' }, { ok: false, status: 404 }, { ok: true, json: dawnJson() }]);
    await expect(fail.loader.load('dawn_village', signal())).rejects.toBeInstanceOf(MapLoadError);
    expect(fail.urls).toHaveLength(TMJ_FETCH_ATTEMPTS);
  });

  it('nội dung không phải map hợp lệ → MapLoadError, không thử lại', async () => {
    const { loader, urls } = setup([{ ok: true, json: { nope: true } }]);
    const err: unknown = await loader.load('windy_meadow', signal()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MapLoadError);
    expect((err as MapLoadError).mapId).toBe('windy_meadow');
    expect(urls).toHaveLength(1);
  });

  it('bị huỷ: dừng ngay với AbortError, không thử lại', async () => {
    const ac = new AbortController();
    const urls: string[] = [];
    const loader = new MapDataLoader({
      fetch: (url) => {
        urls.push(url);
        ac.abort();
        return Promise.reject(new TypeError('aborted by signal'));
      },
      sleep: () => Promise.resolve(),
    });
    const err: unknown = await loader.load('dawn_village', ac.signal).catch((e: unknown) => e);
    expect((err as Error).name).toBe('AbortError');
    expect(urls).toHaveLength(1);
  });

  it('đang được giữ thì không tải lại; thả hết tham chiếu thì lần sau tải lại', async () => {
    const { loader, urls } = setup([
      { ok: true, json: dawnJson() },
      { ok: true, json: dawnJson() },
    ]);
    const id: MapId = 'dawn_village';
    const first = await loader.load(id, signal());
    loader.retain(first);
    loader.retain(first);
    expect(await loader.load(id, signal())).toBe(first);
    loader.release(id);
    expect(loader.isCached(id)).toBe(true);
    loader.release(id);
    expect(loader.isCached(id)).toBe(false);
    await loader.load(id, signal());
    expect(urls).toHaveLength(2);
  });
});

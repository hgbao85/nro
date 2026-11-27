// parseTiledMap: đầu ra cho server/client và các lỗi cấu trúc chưa có fixture file riêng.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { MapIssue } from './map-issues';
import { parseTiledMap } from './parse-tiled-map';

interface ObjectJson {
  id: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  point?: boolean;
  properties?: { name: string; type: string; value: unknown }[];
}
interface LayerJson {
  id: number;
  name: string;
  type: string;
  data?: number[];
  objects?: ObjectJson[];
}
interface MapJson {
  orientation: string;
  infinite: boolean;
  tilewidth: number;
  layers: LayerJson[];
  properties: { name: string; type: string; value: unknown }[];
}

const ALPHA_TEXT = readFileSync(fileURLToPath(new URL('./__fixtures__/alpha.tmj', import.meta.url)), 'utf8');

function alpha(): MapJson {
  return JSON.parse(ALPHA_TEXT) as MapJson;
}

function layer(m: MapJson, name: string): LayerJson {
  const found = m.layers.find((l) => l.name === name);
  if (found === undefined) throw new Error(`fixture thiếu layer ${name}`);
  return found;
}

function object(m: MapJson, layerName: string, name: string): ObjectJson {
  const found = layer(m, layerName).objects?.find((o) => o.name === name);
  if (found === undefined) throw new Error(`fixture thiếu object ${name}`);
  return found;
}

function issuesOf(json: unknown): MapIssue[] {
  const result = parseTiledMap('alpha', json);
  return result.ok ? [] : [...result.issues];
}

function codes(json: unknown): string[] {
  return issuesOf(json).map((i) => `${i.code} ${i.target}`);
}

describe('parseTiledMap', () => {
  it('parse map hợp lệ: kích thước, thuộc tính, collision theo hàng 0/1/2', () => {
    const result = parseTiledMap('alpha', alpha());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const map = result.map;
    expect([map.mapId, map.widthTiles, map.heightTiles, map.tileSize, map.widthPx, map.heightPx]).toEqual([
      'alpha',
      10,
      6,
      32,
      320,
      192,
    ]);
    expect(map.properties).toEqual({
      displayName: 'Bản đồ thử A',
      bgTheme: 'village',
      parallaxFar: 'bg_village_far',
      parallaxNear: 'bg_village_near',
      music: 'bgm_village',
      version: 1,
    });
    const { widthTiles, heightTiles, values } = map.collision;
    expect([widthTiles, heightTiles, values.length]).toEqual([10, 6, 60]);
    expect(values).toBeInstanceOf(Uint8Array);
    const rows = Array.from({ length: heightTiles }, (_, r) => Array.from(values.slice(r * 10, r * 10 + 10)).join(''));
    expect(rows).toEqual(['0000000000', '0002220000', '0000000000', '0000000000', '1111111111', '1111111111']);
  });

  it('đọc spawn, portal, zone, decor', () => {
    const result = parseTiledMap('alpha', alpha());
    if (!result.ok) throw new Error(result.issues.map((i) => i.message).join('\n'));
    const { spawns, portals, zones, decor } = result.map;
    const byName = [...spawns].sort((a, b) => a.name.localeCompare(b.name));
    expect(byName.map(({ name, x, y, facing }) => ({ name, x, y, facing }))).toEqual([
      { name: 'default', x: 80, y: 128, facing: 'right' },
      { name: 'from_beta', x: 176, y: 128, facing: 'left' },
    ]);
    expect(portals).toEqual([
      expect.objectContaining({ name: 'to_beta', x: 256, y: 32, width: 64, height: 96, targetMap: 'beta' }),
    ]);
    expect(portals[0]).toMatchObject({ targetSpawn: 'from_alpha', minLevel: 1 });
    expect(zones).toEqual([expect.objectContaining({ name: 'alpha_safe', type: 'safe', width: 320, height: 192 })]);
    expect(decor).toEqual([expect.objectContaining({ kind: 'tree', x: 48, y: 128 })]);
  });

  it('spawn không có facing thì quay phải; toạ độ được làm tròn', () => {
    const m = alpha();
    const spawn = object(m, 'spawns', 'from_beta');
    delete spawn.properties;
    spawn.x = 176.4;
    const result = parseTiledMap('alpha', m);
    if (!result.ok) throw new Error('phải parse được');
    expect(result.map.spawns.find((s) => s.name === 'from_beta')).toMatchObject({ x: 176, facing: 'right' });
  });

  it('bỏ bit lật/xoay của Tiled ở gid', () => {
    const m = alpha();
    const collision = layer(m, 'collision').data ?? [];
    collision[45] = 0x80000001; // ô rắn bị lật ngang
    const ground = layer(m, 'ground').data ?? [];
    ground[45] = 0x40000000 + 3; // ô hiển thị bị lật dọc
    const result = parseTiledMap('alpha', m);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.map.collision.values[45]).toBe(1);
  });

  it.each([42, null, 'map', [], {}, { type: 'map' }])('JSON không phải map Tiled (%j) → TILED_FORMAT', (json) => {
    const issues = issuesOf(json);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.code === 'TILED_FORMAT' && i.message.startsWith('[alpha] map:'))).toBe(true);
  });

  it('từ chối map không orthogonal, vô hạn hoặc ô khác 32 px', () => {
    const m = alpha();
    m.orientation = 'isometric';
    m.infinite = true;
    m.tilewidth = 16;
    expect(codes(m)).toEqual(['MAP_UNSUPPORTED map', 'MAP_UNSUPPORTED map', 'MAP_UNSUPPORTED map']);
  });

  it('parallax/music phải là key theo bgTheme; version phải là int', () => {
    const m = alpha();
    const set = (name: string, type: string, value: unknown): void => {
      const p = m.properties.find((x) => x.name === name);
      if (p === undefined) throw new Error(name);
      p.type = type;
      p.value = value;
    };
    set('parallaxNear', 'string', 'bg_meadow_near');
    set('music', 'string', 'village_song');
    set('version', 'string', '1');
    expect(codes(m)).toEqual([
      'PROPERTY_TYPE property "version"',
      'PROPERTY_VALUE property "parallaxNear"',
      'PROPERTY_VALUE property "music"',
    ]);
  });

  it('báo layer sai loại, layer trùng tên', () => {
    const m = alpha();
    layer(m, 'ground').type = 'objectgroup';
    m.layers.push({ ...layer(m, 'decor'), id: 99 });
    expect(codes(m)).toEqual(['LAYER_TYPE layer "ground"', 'LAYER_DUPLICATE layer "decor"']);
  });

  it('layer hiển thị không được dùng ô của tiles_collision', () => {
    const m = alpha();
    const front = layer(m, 'foreground_decor').data ?? [];
    front[0] = 2;
    const issue = issuesOf(m)[0];
    expect(issue?.code).toBe('TILE_INVALID');
    expect(issue?.message).toContain('[alpha] layer "foreground_decor"');
    expect(issue?.message).toContain('gid 2');
  });

  it('kiểm hình dạng object: portal phải là rectangle, spawn phải là point, không xoay', () => {
    const m = alpha();
    const portal = object(m, 'portals', 'to_beta');
    portal.point = true;
    portal.width = 0;
    portal.height = 0;
    const spawn = object(m, 'spawns', 'default');
    delete spawn.point;
    spawn.width = 20;
    spawn.height = 44;
    const zone = object(m, 'zones', 'alpha_safe');
    zone.rotation = 90;
    expect(codes(m)).toEqual([
      'OBJECT_SHAPE spawn "default"',
      'OBJECT_SHAPE portal "to_beta"',
      'OBJECT_SHAPE zone "alpha_safe"',
    ]);
  });

  it('báo portal thiếu tên/thuộc tính, decor sai kind, facing sai, id object trùng', () => {
    const m = alpha();
    const portal = object(m, 'portals', 'to_beta');
    portal.name = '';
    portal.properties = (portal.properties ?? []).filter((p) => p.name !== 'targetSpawn');
    const decor = layer(m, 'decor').objects?.[0];
    if (decor === undefined) throw new Error('fixture thiếu decor');
    const kind = decor.properties?.find((p) => p.name === 'kind');
    if (kind !== undefined) kind.value = 'statue';
    const spawn = object(m, 'spawns', 'from_beta');
    const facing = spawn.properties?.find((p) => p.name === 'facing');
    if (facing !== undefined) facing.value = 'up';
    object(m, 'spawns', 'default').id = decor.id;
    const portalId = portal.id;
    expect(codes(m)).toEqual([
      `OBJECT_LABEL object #${decor.id}`,
      `OBJECT_LABEL portal #${portalId}`,
      'PROPERTY_VALUE spawn "from_beta" property "facing"',
      `PROPERTY_MISSING portal #${portalId} property "targetSpawn"`,
      `PROPERTY_VALUE decor #${decor.id} property "kind"`,
    ]);
  });
});

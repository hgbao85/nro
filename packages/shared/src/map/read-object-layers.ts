// Đọc 4 object layer bắt buộc: spawns (point), portals (rectangle), zones (rectangle), decor (point).
import type { Facing } from '../protocol/payloads';
import type { MapIssueList } from './map-issues';
import { MapIssueCode, objectLabel } from './map-issues';
import type { DecorKind, MapDecor, MapPortal, MapSpawn, MapZone, ZoneType } from './map-types';
import { DECOR_KINDS, DEFAULT_SPAWN_FACING, MapLayer, ZONE_TYPES } from './map-types';
import { findLayer } from './read-tile-layers';
import { PropertyReader } from './tiled-properties';
import type { TiledMap, TiledObject } from './tiled-types';
import { TiledObjectGroupSchema } from './tiled-types';

export interface MapObjects {
  readonly spawns: readonly MapSpawn[];
  readonly portals: readonly MapPortal[];
  readonly zones: readonly MapZone[];
  readonly decor: readonly MapDecor[];
}

type Shape = 'point' | 'rectangle' | 'ellipse' | 'polygon' | 'polyline' | 'text' | 'tile';

function shapeOf(o: TiledObject): Shape {
  if (o.point === true) return 'point';
  if (o.ellipse === true) return 'ellipse';
  if (o.polygon !== undefined) return 'polygon';
  if (o.polyline !== undefined) return 'polyline';
  if (o.text !== undefined) return 'text';
  if (o.gid !== undefined) return 'tile';
  return 'rectangle';
}

function readGroup(tiled: TiledMap, name: string, issues: MapIssueList): readonly TiledObject[] | undefined {
  const base = findLayer(tiled.layers, name, issues);
  if (base === undefined) return undefined;
  const target = `layer "${name}"`;
  if (base.type !== 'objectgroup') {
    issues.add(MapIssueCode.LAYER_TYPE, target, `phải là objectgroup, đang là ${base.type}`);
    return undefined;
  }
  const parsed = TiledObjectGroupSchema.safeParse(base);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    issues.add(MapIssueCode.TILED_FORMAT, target, `${first?.path.join('.') ?? ''} ${first?.message ?? ''}`.trim());
    return undefined;
  }
  return parsed.data.objects;
}

/** Kiểm hình dạng; rectangle phải có kích thước dương và không xoay. */
function checkShape(o: TiledObject, want: 'point' | 'rectangle', label: string, issues: MapIssueList): boolean {
  const shape = shapeOf(o);
  if (shape !== want) {
    issues.add(MapIssueCode.OBJECT_SHAPE, label, `phải là ${want}, đang là ${shape}`);
    return false;
  }
  if (want === 'rectangle' && (o.width <= 0 || o.height <= 0)) {
    issues.add(MapIssueCode.OBJECT_SHAPE, label, `kích thước phải dương, đang là ${o.width}×${o.height}`);
    return false;
  }
  if (o.rotation !== 0) {
    issues.add(MapIssueCode.OBJECT_SHAPE, label, `không được xoay (rotation = ${o.rotation})`);
    return false;
  }
  return true;
}

/** Spawn và portal bắt buộc có tên duy nhất trong layer. */
function requireUniqueLabels(objects: readonly TiledObject[], kind: string, issues: MapIssueList): void {
  const seen = new Set<string>();
  for (const o of objects) {
    if (o.name.trim() === '') issues.add(MapIssueCode.OBJECT_LABEL, objectLabel(kind, '', o.id), 'thiếu tên');
    else if (seen.has(o.name)) issues.add(MapIssueCode.OBJECT_LABEL, objectLabel(kind, o.name, o.id), 'trùng tên');
    seen.add(o.name);
  }
}

function readSpawn(o: TiledObject, issues: MapIssueList): MapSpawn | undefined {
  const label = objectLabel('spawn', o.name, o.id);
  if (!checkShape(o, 'point', label, issues)) return undefined;
  const reader = new PropertyReader(o.properties, issues, label);
  const facing = reader.optionalString('facing') ?? DEFAULT_SPAWN_FACING;
  if (facing !== 'left' && facing !== 'right') {
    reader.reject('facing', `phải là "left" hoặc "right", đang là "${facing}"`);
    return undefined;
  }
  const value: Facing = facing;
  return { id: o.id, name: o.name, x: Math.round(o.x), y: Math.round(o.y), facing: value };
}

function readPortal(o: TiledObject, issues: MapIssueList): MapPortal | undefined {
  const label = objectLabel('portal', o.name, o.id);
  if (!checkShape(o, 'rectangle', label, issues)) return undefined;
  const reader = new PropertyReader(o.properties, issues, label);
  const targetMap = reader.string('targetMap');
  const targetSpawn = reader.string('targetSpawn');
  const minLevel = reader.int('minLevel', 1);
  if (targetMap === undefined || targetSpawn === undefined || minLevel === undefined) return undefined;
  return { id: o.id, name: o.name, x: o.x, y: o.y, width: o.width, height: o.height, targetMap, targetSpawn, minLevel };
}

function isZoneType(value: string): value is ZoneType {
  return (ZONE_TYPES as readonly string[]).includes(value);
}

function readZone(o: TiledObject, issues: MapIssueList): MapZone | undefined {
  const label = objectLabel('zone', o.name, o.id);
  if (!checkShape(o, 'rectangle', label, issues)) return undefined;
  const reader = new PropertyReader(o.properties, issues, label);
  const type = reader.string('type');
  if (type === undefined) return undefined;
  if (!isZoneType(type)) {
    reader.reject('type', `phải là ${ZONE_TYPES.join(' hoặc ')}, đang là "${type}"`);
    return undefined;
  }
  return { id: o.id, name: o.name, type, x: o.x, y: o.y, width: o.width, height: o.height };
}

function isDecorKind(value: string): value is DecorKind {
  return (DECOR_KINDS as readonly string[]).includes(value);
}

function readDecor(o: TiledObject, issues: MapIssueList): MapDecor | undefined {
  const label = objectLabel('decor', o.name, o.id);
  if (!checkShape(o, 'point', label, issues)) return undefined;
  const reader = new PropertyReader(o.properties, issues, label);
  const kind = reader.string('kind');
  if (kind === undefined) return undefined;
  if (!isDecorKind(kind)) {
    reader.reject('kind', `phải là một trong ${DECOR_KINDS.join(', ')}, đang là "${kind}"`);
    return undefined;
  }
  return { id: o.id, name: o.name, kind, x: o.x, y: o.y };
}

function collect<T>(objects: readonly TiledObject[] | undefined, read: (o: TiledObject) => T | undefined): T[] {
  const out: T[] = [];
  for (const o of objects ?? []) {
    const item = read(o);
    if (item !== undefined) out.push(item);
  }
  return out;
}

export function readObjectLayers(tiled: TiledMap, issues: MapIssueList): MapObjects {
  const spawnObjects = readGroup(tiled, MapLayer.SPAWNS, issues);
  const portalObjects = readGroup(tiled, MapLayer.PORTALS, issues);
  const zoneObjects = readGroup(tiled, MapLayer.ZONES, issues);
  const decorObjects = readGroup(tiled, MapLayer.DECOR, issues);

  const ids = new Set<number>();
  for (const o of [spawnObjects, portalObjects, zoneObjects, decorObjects].flatMap((g) => g ?? [])) {
    if (ids.has(o.id))
      issues.add(MapIssueCode.OBJECT_LABEL, `object #${o.id}`, 'trùng id object (Tiled cần id duy nhất)');
    ids.add(o.id);
  }
  requireUniqueLabels(spawnObjects ?? [], 'spawn', issues);
  requireUniqueLabels(portalObjects ?? [], 'portal', issues);

  return {
    spawns: collect(spawnObjects, (o) => readSpawn(o, issues)),
    portals: collect(portalObjects, (o) => readPortal(o, issues)),
    zones: collect(zoneObjects, (o) => readZone(o, issues)),
    decor: collect(decorObjects, (o) => readDecor(o, issues)),
  };
}

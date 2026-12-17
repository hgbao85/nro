// Hợp đồng `window.__DW_DEBUG__` của D-18 (NT1-40; ARCHITECTURE.md mục 16.3): trường bắt buộc và kiểu của chúng.
// Hàm thuần, không gọi Playwright: `e2e/debug-contract.spec.ts` kiểm khung debug đọc từ trang, còn
// `tools/bundle-scan/d18-contract.spec.mjs` đối chiếu `D18_DEBUG_FIELDS` với dòng D-18 của docs/DECISIONS.md.

/** Trường D-18 theo từng tầng: gốc, `map`, `self`, mỗi phần tử của `entities`. */
export const D18_DEBUG_FIELDS = {
  top: ['map', 'tick', 'self', 'entities', 'fps', 'pingMs', 'connection'],
  map: ['mapId', 'instanceId'],
  self: ['eid', 'predicted', 'server', 'ackSeq', 'pendingInputs', 'corrections'],
  entity: ['eid', 'name', 'x', 'y', 'anim', 'flags'],
} as const;

type Fields = Record<string, unknown>;

function isRecord(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isCount(value: unknown): boolean {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function missingKeys(path: string, value: Fields, keys: readonly string[]): string[] {
  return keys.filter((key) => !(key in value)).map((key) => `${path}.${key}: thiếu`);
}

function checkVec(path: string, value: unknown): string[] {
  if (!isRecord(value)) return [`${path}: không phải {x, y}`];
  return (['x', 'y'] as const).filter((k) => !isFiniteNumber(value[k])).map((k) => `${path}.${k}: không phải số`);
}

function checkMap(value: unknown): string[] {
  if (!isRecord(value)) return ['map: không phải object (map chưa dựng?)'];
  const problems = missingKeys('map', value, D18_DEBUG_FIELDS.map);
  for (const key of D18_DEBUG_FIELDS.map) {
    const v = value[key];
    if (key in value && (typeof v !== 'string' || v === '')) problems.push(`map.${key}: không phải chuỗi khác rỗng`);
  }
  return problems;
}

function checkSelf(value: unknown): string[] {
  if (!isRecord(value)) return ['self: không phải object (map chưa dựng?)'];
  const problems = missingKeys('self', value, D18_DEBUG_FIELDS.self);
  if (!isCount(value.eid) || value.eid === 0) problems.push('self.eid: không phải số nguyên dương');
  problems.push(...checkVec('self.predicted', value.predicted), ...checkVec('self.server', value.server));
  for (const key of ['ackSeq', 'pendingInputs', 'corrections'] as const) {
    if (!isCount(value[key])) problems.push(`self.${key}: không phải số nguyên ≥ 0`);
  }
  return problems;
}

function checkEntity(path: string, value: unknown): string[] {
  if (!isRecord(value)) return [`${path}: không phải object`];
  const problems = missingKeys(path, value, D18_DEBUG_FIELDS.entity);
  if (!isCount(value.eid)) problems.push(`${path}.eid: không phải số nguyên`);
  if (typeof value.name !== 'string' || value.name === '') problems.push(`${path}.name: không phải chuỗi khác rỗng`);
  for (const key of ['x', 'y', 'anim', 'flags'] as const) {
    if (!isFiniteNumber(value[key])) problems.push(`${path}.${key}: không phải số`);
  }
  return problems;
}

function checkEntities(value: unknown, partnerLabel: string): string[] {
  if (!Array.isArray(value)) return ['entities: không phải mảng'];
  const problems = value.flatMap((entity: unknown, i) => checkEntity(`entities[${i}]`, entity));
  const hasPartner = value.some((entity: unknown) => isRecord(entity) && entity.name === partnerLabel);
  if (!hasPartner) problems.push(`entities: không có người chơi ${partnerLabel}`);
  return problems;
}

/**
 * Các vi phạm hợp đồng D-18 của một khung `__DW_DEBUG__` đọc lúc đang ở thế giới (socket `active`, đã có `time:pong`)
 * và đang thấy người chơi `partnerLabel`; mảng rỗng là đạt.
 */
export function d18Problems(frame: unknown, partnerLabel: string): string[] {
  if (!isRecord(frame)) return ['__DW_DEBUG__: không phải object'];
  const problems = missingKeys('__DW_DEBUG__', frame, D18_DEBUG_FIELDS.top);
  problems.push(...checkMap(frame.map));
  // tick = tick server ước lượng theo đồng hồ đã đồng bộ (clock-sync), là số thực, không phải số nguyên.
  if (!isFiniteNumber(frame.tick) || frame.tick <= 0) problems.push('tick: không phải số dương');
  problems.push(...checkSelf(frame.self), ...checkEntities(frame.entities, partnerLabel));
  if (!isFiniteNumber(frame.fps) || frame.fps <= 0) problems.push('fps: không phải số dương');
  if (!isFiniteNumber(frame.pingMs) || frame.pingMs < 0) problems.push('pingMs: không phải số ≥ 0');
  if (frame.connection !== 'active') problems.push(`connection: ${String(frame.connection)} (cần 'active')`);
  return problems;
}

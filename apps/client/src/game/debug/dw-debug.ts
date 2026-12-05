// Cài biến debug toàn cục của dev (D-18, ARCHITECTURE.md mục 16.3, A-229). Chỉ được nạp qua import động nằm trong
// nhánh `import.meta.env.DEV` của game/index.ts, nên bản build production không chứa file này (NT1-40).
// Mỗi lần đọc trả một bản sao đã đóng băng sâu của khung vừa ghi (ghi mỗi frame), nên chỉ đọc được.
import type { DebugSink, DwDebugSnapshot } from './debug-types';

const GLOBAL_KEY = '__DW_DEBUG__';

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export function installDwDebug(target: object = window): DebugSink {
  let last: DwDebugSnapshot | null = null;
  Object.defineProperty(target, GLOBAL_KEY, {
    configurable: true,
    enumerable: false,
    get: () => (last === null ? null : deepFreeze(structuredClone(last))),
  });
  return {
    record(frame) {
      last = frame;
    },
    detach() {
      last = null;
      Reflect.deleteProperty(target, GLOBAL_KEY);
    },
  };
}

// Đoạn JS chạy trong trang quan sát. Viết dạng chuỗi (biểu thức IIFE), không phải hàm TS: tsx biên dịch hàm có tên kèm
// helper `__name` mà trang không có. Kết quả trả về Node được kiểm bằng zod trước khi dùng.
import { z } from 'zod';

/** Một lần đọc `window.__DW_DEBUG__` (dev, D-18); null khi chưa có màn Game. */
export const SAMPLE_SCRIPT = `(() => {
  const d = window.__DW_DEBUG__;
  if (d === undefined || d === null) return null;
  const mem = performance.memory;
  return {
    frame: d.frame,
    t: performance.now(),
    fps: d.fps,
    connection: d.connection,
    phase: d.transition.phase,
    mapId: d.map === null ? null : d.map.mapId,
    instanceId: d.map === null ? null : d.map.instanceId,
    eid: d.self === null ? null : d.self.eid,
    selfX: d.self === null ? null : d.self.server.x,
    camera: { scrollX: d.camera.scrollX, scrollY: d.camera.scrollY, viewW: d.camera.viewW, viewH: d.camera.viewH },
    others: d.entities.map((e) => [e.x, e.y]),
    heap: mem === undefined ? null : mem.usedJSHeapSize,
  };
})()`;

const finite = z.number().finite();

export const PageSampleSchema = z
  .object({
    frame: finite,
    t: finite,
    fps: finite,
    connection: z.string(),
    phase: z.string(),
    mapId: z.string().nullable(),
    instanceId: z.string().nullable(),
    eid: finite.nullable(),
    selfX: finite.nullable(),
    camera: z.object({ scrollX: finite, scrollY: finite, viewW: finite, viewH: finite }),
    others: z.array(z.tuple([finite, finite])),
    heap: finite.nullable(),
  })
  .nullable();

export type PageSample = NonNullable<z.infer<typeof PageSampleSchema>>;

/** Tên trình dựng hình WebGL (đọc từ canvas tạm, không chạm canvas game), như e2e/support/machine-load.ts. */
export const RENDERER_SCRIPT = `(() => {
  const gl = document.createElement('canvas').getContext('webgl');
  if (gl === null) return 'không có WebGL';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info !== null ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const lose = gl.getExtension('WEBGL_lose_context');
  if (lose !== null) lose.loseContext();
  return typeof name === 'string' ? name : 'không rõ';
})()`;

/** Bản sao JSON của `__DW_DEBUG__.smoothness` (D-01, gồm `extras` chỉ để báo cáo); null khi chưa có. */
export const SMOOTHNESS_SCRIPT = `(() => {
  const d = window.__DW_DEBUG__;
  if (d === undefined || d === null || d.smoothness === undefined) return null;
  return JSON.parse(JSON.stringify(d.smoothness));
})()`;

const DistributionSchema = z
  .object({ max: finite.nullable(), p95: finite.nullable(), min: finite.nullable() })
  .passthrough();

/** Phần của `smoothness` mà báo cáo tóm tắt; các trường khác giữ nguyên văn trong `observer.smoothness`. */
export const SmoothnessPeekSchema = z
  .object({
    driftPx: z.object({ others: DistributionSchema }).passthrough(),
    fps: DistributionSchema,
  })
  .passthrough();

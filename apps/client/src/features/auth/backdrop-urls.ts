// Ảnh hình nền ngoài game dạng object URL (A-188): nhờ Web Worker sinh hai lớp parallax, rồi ở luồng chính chỉ chép
// điểm ảnh vào canvas (putImageData) và mã hoá PNG bất đồng bộ (toBlob). Mỗi trang sinh một lần, dùng lại cho mọi màn.
// Không có Worker, worker lỗi hay không có canvas → null: chỉ còn nền trời CSS, như khi trình duyệt không vẽ được.
import { pixelImageToCanvas, type ParallaxLayer, type PixelImage } from '../../game/assets/procedural';
import { isBackdropLayers, type BackdropLayers } from './backdrop-render';

export type BackdropUrls = Readonly<Record<ParallaxLayer, string>>;

/** Tạo worker sinh ảnh; null khi trình duyệt không có Worker. */
export type BackdropWorkerFactory = () => Worker | null;

export interface BackdropLoader {
  /** Promise dùng chung cho mọi lần gọi; không bao giờ reject. */
  load(): Promise<BackdropUrls | null>;
  /** Kết quả đã có (để màn mới hiện ngay hình nền), null khi chưa xong hoặc không vẽ được. */
  current(): BackdropUrls | null;
}

function defaultWorkerFactory(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  return new Worker(new URL('./backdrop-layers.worker.ts', import.meta.url), { type: 'module' });
}

function receiveLayers(worker: Worker): Promise<BackdropLayers | null> {
  return new Promise((resolve) => {
    const finish = (layers: BackdropLayers | null) => {
      worker.terminate();
      resolve(layers);
    };
    worker.onmessage = (event: MessageEvent<unknown>) => finish(isBackdropLayers(event.data) ? event.data : null);
    worker.onerror = () => finish(null);
    worker.postMessage(null);
  });
}

function toObjectUrl(img: PixelImage): Promise<string | null> {
  const canvas = pixelImageToCanvas(img);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob === null ? null : URL.createObjectURL(blob)), 'image/png');
  });
}

async function generate(createWorker: BackdropWorkerFactory): Promise<BackdropUrls | null> {
  try {
    const worker = createWorker();
    if (worker === null) return null;
    const layers = await receiveLayers(worker);
    if (layers === null) return null;
    const [far, near] = await Promise.all([toObjectUrl(layers.far), toObjectUrl(layers.near)]);
    return far !== null && near !== null ? { far, near } : null;
  } catch {
    return null; // trang trí thuần tuý: lỗi nào cũng chỉ mất hai lớp ảnh
  }
}

export function createBackdropLoader(createWorker: BackdropWorkerFactory = defaultWorkerFactory): BackdropLoader {
  let pending: Promise<BackdropUrls | null> | undefined;
  let resolved: BackdropUrls | null = null;
  return {
    load() {
      pending ??= generate(createWorker).then((urls) => {
        resolved = urls;
        return urls;
      });
      return pending;
    },
    current: () => resolved,
  };
}

/** Bộ nạp dùng chung của trang. */
export const backdropLoader = createBackdropLoader();

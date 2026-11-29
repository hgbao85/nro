// Web Worker sinh hai lớp parallax của hình nền ngoài game (A-188): việc sinh ảnh tốn CPU nên chạy ngoài luồng chính,
// Boot và màn đăng nhập không bao giờ phải chờ nó. Nhận một tin nhắn bất kỳ, trả hai PixelImage (chuyển buffer).
import { renderBackdropLayers, transferableBuffers } from './backdrop-render';

/** Phần của DedicatedWorkerGlobalScope mà file này dùng (tsconfig client không nạp lib WebWorker). */
interface BackdropWorkerScope {
  onmessage: (() => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}

const scope = self as unknown as BackdropWorkerScope;

scope.onmessage = () => {
  const layers = renderBackdropLayers();
  scope.postMessage(layers, transferableBuffers(layers));
};

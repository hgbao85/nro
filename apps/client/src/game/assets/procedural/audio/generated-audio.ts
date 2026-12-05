// Kết quả của bộ sinh âm thanh: mẫu PCM mono dạng số thực [-1, 1], đủ để tạo AudioBuffer mà không cần biết âm
// thanh được tổng hợp thế nào (file âm thanh thật về sau cung cấp cùng dữ liệu).

export const PROCEDURAL_AUDIO_SAMPLE_RATE = 22_050;

export interface GeneratedAudio {
  readonly sampleRate: number;
  readonly samples: Float32Array;
  /** Nhạc nền lặp vòng; tiếng hiệu ứng phát một lần. */
  readonly loop: boolean;
}

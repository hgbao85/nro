// Nạp trước (`--require`) trong tiến trình server con của integration test (A-301), không bao giờ nằm trong src:
// Windows không cho tiến trình khác gửi SIGINT/SIGTERM êm tới một tiến trình, nên test gửi tên tín hiệu qua kênh IPC
// và file này phát lại thành sự kiện tín hiệu trong chính tiến trình con (Nest và chốt 15 s nghe các sự kiện đó).
'use strict';
process.on('message', (m) => {
  if (m === 'SIGINT' || m === 'SIGTERM') process.emit(m, m);
});
if (process.channel) process.channel.unref();

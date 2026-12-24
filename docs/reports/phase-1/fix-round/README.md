# Bằng chứng vòng sửa GĐ1 (23–24/12/2026)

Đi kèm mục 12 của [../../PHASE-1-DEV-REPORT.md](../../PHASE-1-DEV-REPORT.md). Mã được kiểm ở các lượt ngày 24/12 là cây làm việc trên `0a6eab4`, được commit cùng thư mục này. Riêng `perf-nt123-x9-2026-12-23.json` đo lúc 14:02–14:37 ngày 23/12 trên bản trước đó của cây này: đã có D-54, nhưng bản ghi vi phạm và bộ dò trang khựng còn được sửa sau đó (A-389). Giờ trong tên file là UTC+7; giờ trong file JSON là UTC.

| File | Nội dung | Dùng ở |
|---|---|---|
| `static-2026-12-23.txt` | Mã thoát và thời gian của unit, typecheck, lint, format, build, scan:bundle | 12.2 |
| `gates-2026-12-24.txt` | Bốn lượt `pnpm test` (gate2 đến gate5 là lượt 1 đến 4 của báo cáo; hai lượt sau chạy trên commit `b940872`): giờ, mã thoát, sha256 của `git diff` không tính tài liệu và file chưa theo dõi, số test, coverage, test hỏng; ghi chú về lượt bị dừng ngày 23/12 | 12.2 |
| `webkit-crash-2026-12-24.txt` | Trích trace của test WebKit hỏng ở lượt 1: các bước và sự kiện mở, đóng trang | 12.2 |
| `nt130-x10-progress.txt`, `nt130-x10-2026-12-24.json` | Giờ và mã thoát từng trình duyệt; kết quả từng ca của `reconnect.spec.ts`, `network-cut.spec.ts` ×10 và ma trận cắt 3; 7; 9 s ×10 (mốc từng lần thử, lúc vào lại, lệch vị trí, CPU) | 12.3 |
| `perf-x10-progress.txt` | Giờ và mã thoát của 10 lượt `pnpm test:perf` | 12.4 |
| `perf-x10-2026-12-24.json` | Rút gọn `perf-summary.json` của 10 lượt: mọi số đo, số đo A-354, số lượt rAF mỗi giây, các lần khựng chung, chi tiết vi phạm (rỗng ở cả 10 lượt) | 12.4 |
| `perf-x10-table.txt` | Bảng dạng chữ của 10 lượt, kèm dòng tóm tắt về khựng hình | 12.4 |
| `perf-nt123-x9-2026-12-23.json` | 9 test NT1-23 (5 lượt chạy) ngày 23/12: 7 đạt, 2 trượt vế (c), có chi tiết vi phạm | 12.4 |
| `raf-probe-2026-12-24.txt` | Số lượt rAF mỗi giây của hai trang trống, không có game, đo lúc 12:07, sau loạt 10 lượt; tần số quét Windows báo lúc 12:19 | 12.4 |
| `seed-while-running-2026-12-24.txt` | `pnpm db:seed` và `pnpm bootstrap` khi server bản build (`node dist/main.js`) đang chạy | 12.5 |
| `seed-under-pnpm-dev-2026-12-23.txt` | Hai lệnh đó khi `pnpm dev` đang chạy; các PID của server cho thấy server tự khởi động lại | 12.5 |

Log đầy đủ, trace và báo cáo HTML của Playwright không chép vào đây vì kích thước.

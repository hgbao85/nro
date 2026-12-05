# DRAGON WORLD — Quy tắc bản quyền và danh sách từ cấm

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.4 (thêm 3 điều cấm về tóc ở mục 4 theo D-48; danh sách từ không đổi). Bản 1.3: quy tắc phối màu ở mục 4 áp cho mọi giai đoạn theo D-47; bổ sung căn cứ D-41, D-42, D-47 |
| Ngày | 2026-12-05 |
| Căn cứ | [MASTER_SPEC.md](MASTER_SPEC.md) mục "Điều chỉnh so với bản yêu cầu gốc", điểm 1 (tính nguyên bản); quyết định D-22, D-23, D-25, D-41, D-42, D-47, D-48 trong [DECISIONS.md](DECISIONS.md) |

> **Đây là file DUY NHẤT trong repo được phép ghi các từ cấm** (D-22). Máy quét bản quyền bỏ qua đúng file này (`docs/LEGAL.md`). Mọi file khác, kể cả `CLAUDE.md` và `docs/MASTER_SPEC.md`, chỉ được trỏ tới file này và **không** viết lại các từ bên dưới, kể cả trong câu "không dùng X".

## 1. Nguyên tắc

1. Dragon World là game **nguyên bản** cùng thể loại MMORPG 2D side-scrolling cổ điển. Thể loại, cơ chế chung (đánh quái, lên cấp, tổ đội, bang hội, giao dịch...) là ý tưởng chung, được phép dùng.
2. **Không** dùng tên, nhân vật, chủng tộc, bản đồ, vật phẩm, kỹ năng, câu thoại, cốt truyện, hình ảnh, âm thanh, logo hay giao diện của bất kỳ game, truyện, phim hay thương hiệu nào khác.
3. Mọi asset phải tự tạo (tự vẽ, sinh bằng code) hoặc có giấy phép rõ ràng (CC0, CC-BY có ghi công, OFL cho font...). Nguồn gốc và giấy phép chỉ ghi ở [ASSETS.md](ASSETS.md) (D-25).
4. Khi nhắc tới tác phẩm khác trong tài liệu, chỉ dùng cách nói chung: "game/thương hiệu khác", "tài sản trí tuệ của bên thứ ba".

## 2. Danh sách A — từ cấm tuyệt đối

Không được xuất hiện ở bất kỳ đâu trong repo (code, tên biến, tên file, comment, tài liệu, commit message, dữ liệu seed, chuỗi hiển thị, asset), trừ file này. Cách so khớp (giống TC-P1-IP-01 của QA): chuẩn hoá NFD, bỏ dấu (kể cả chữ đ thành d), không phân biệt hoa thường, bỏ mọi ký tự ngăn cách (gạch ngang, gạch dưới, dấu chấm) và khoảng trắng (kể cả xuống dòng), rồi tìm **chuỗi con**. Máy quét chỉ lấy từ cấm trong các ô của bảng dưới đây. Vì vậy dạng viết liền, có dấu cách, gạch nối hay camelCase đều bị bắt.

| Nhóm | Từ cấm |
|---|---|
| Tên game / thương hiệu | `ngọc rồng`, `ngoc rong`, `ngọc rồng online`, `dragon ball`, `dragonball`, `dragon-ball` |
| Tên chủng tộc | `namec`, `namek`, `namekian`, `xayda`, `saiyan`, `super saiyan` |
| Nhân vật | `goku`, `vegeta`, `piccolo`, `frieza`, `kakarot` |
| Vật phẩm, kỹ năng, địa danh, thiết bị | `kame`, `kamehameha`, `senzu`, `kaioken`, `thần long`, `than long`, `shenron`, `capsule corp`, `scouter` |

## 3. Danh sách B — từ hạn chế

| Từ | Quy tắc |
|---|---|
| `nro` (viết tắt) | Chỉ được xuất hiện trong **đường dẫn thư mục repo** (`D:\nro`), vì tên thư mục giữ nguyên (D-23). Không dùng trong code, tên package, tên biến, tên DB, tên container, chữ hiển thị hay tiêu đề tài liệu. Package dùng scope `@dw/*`; README có tiêu đề "Dragon World". |

## 4. Thiết kế phải tránh (dù không dùng tên)

Không thiết kế nhân vật, chủng tộc, kỹ năng hay vật phẩm **giống rõ rệt** tác phẩm khác, cụ thể:

- Chủng tộc da xanh lá có râu ăng-ten trên đầu.
- Biến hình tóc vàng dựng đứng, hào quang vàng; nhân vật có đuôi khỉ.
- Thiết bị đeo một bên mắt để đo sức mạnh; giáp vai kiểu "chiến binh vũ trụ" đi kèm thiết bị đó.
- Cơ chế thu thập bộ ngọc/quả cầu phép để triệu hồi rồng ban điều ước.
- Hạt/đậu hồi phục toàn bộ HP/KI tức thì; vật phẩm "viên nang" bung ra thành nhà/xe.
- Tên chiêu sóng năng lượng, tư thế ra chiêu đặc trưng hoặc tiếng hô của tác phẩm khác.
- Võ phục màu cam phối với áo lót, đai hoặc cổ tay xanh lam, ở bất kỳ tộc nào và ở mọi giai đoạn (D-41, D-47). Trang phục Nhân Tộc không dùng màu cam ở cả màu chính lẫn đai/viền.
- Tóc màu vàng hoặc hoàng kim ở bất kỳ kiểu tóc nhọn/dựng nào; màu tóc vàng chỉ được dùng cho kiểu buộc hoặc rủ (D-48).
- Tóc đen có nhiều chỏm nhọn toả đều ra mọi hướng (D-48).
- Tóc dựng thẳng lên kiểu ngọn lửa (D-48).

Thiết kế nguyên bản của 3 chủng tộc Dragon World (Nhân Tộc `HUMAN`, Linh Tộc `SPIRIT`, Huyết Tộc `BLOOD`) được mô tả trong [MASTER_SPEC.md](MASTER_SPEC.md) Phần 4 và [ASSETS.md](ASSETS.md).

## 5. Kiểm tra

- **Khi viết:** trước khi commit, tự quét Danh sách A theo đúng cách so khớp ở mục 2 và Danh sách B theo ranh giới từ (`nro` đứng riêng). `nro` chỉ chấp nhận trong đường dẫn `D:\nro`.
- **Chuỗi con trong định danh và câu chữ:** vì máy quét bỏ ký tự ngăn cách và so chuỗi con, hai từ vô hại ghép lại vẫn có thể tạo ra một từ cấm. Ví dụ: `name` + hậu tố bắt đầu bằng `k`/`K` (`nameKey`, `username_key`) hoặc bằng `c`/`C` (`nameCheck`, `nameColumn`, `renameCharacter`); cụm tiếng Việt "xây" + từ bắt đầu bằng "d" rồi "a" (sau khi bỏ dấu). Quy tắc:
  - Không đặt hậu tố bắt đầu bằng `k`/`K` hoặc `c`/`C` ngay sau `name`. Cột tên chuẩn hoá dùng hậu tố `Normalized`: `nameNormalized`, `usernameNormalized` ([DATABASE.md](DATABASE.md) mục 1.2).
  - Áp dụng cho tên biến, tên hàm, tên cột, tên file, tên test, `data-testid`, chuỗi hiển thị và câu trong tài liệu.
  - Gặp kết quả quét thì đổi tên hoặc viết lại câu, không thêm ngoại lệ.
- **Máy quét của QA:** quét toàn repo, bỏ qua đúng `docs/LEGAL.md`. Danh sách từ cấm của QA lưu dạng mã hoá base64 trong `qa/data/banned-words.json` nên file đó không vi phạm.
- **Danh sách trong code (D-42):** lớp 2 của bộ lọc tên nhân vật cần Danh sách A lúc chạy. Code chỉ được giữ danh sách ở dạng mã hoá base64 (không giữ chữ rõ) trong `packages/shared/src/character/reserved-names.ts`, giải mã khi nạp module. Một unit test đọc bảng ở mục 2 của file này và kiểm danh sách đã mã hoá khớp đúng (thiếu 0, thừa 0). Đổi danh sách ở đây thì cập nhật chuỗi mã hoá trong cùng commit.
- **Từ GĐ1:** thêm script quét bản quyền vào bước lint/CI của dự án; script đọc danh sách từ các ô của bảng Danh sách A (mục 2) và Danh sách B (mục 3), bỏ qua chính file này.
- **Vi phạm:** QA xếp mức **Blocker**. Sửa ngay, không gộp vào việc khác.

## 6. Thay đổi danh sách

Chỉ trưởng dự án được thêm/bớt từ trong file này. Mỗi lần thay đổi phải tăng phiên bản ở đầu file và ghi lý do vào [DECISIONS.md](DECISIONS.md).

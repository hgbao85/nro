KẾT LUẬN RETEST P0 (53ab0cb): KHÔNG ĐẠT – còn mở 0, mới 10 (2 Major, 8 Minor) – chi tiết ở mục 10

KẾT LUẬN P0 vòng 1 (9e20adb): KHÔNG ĐẠT – 1 Blocker, 18 Major, 35 Minor

# DRAGON WORLD – Báo cáo kiểm thử Giai đoạn 0 (tài liệu)

| Mục | Giá trị |
|---|---|
| Người kiểm | Session QA (độc lập) |
| Người giao | Session Prompt (trưởng dự án) |
| Ngày | 2026-11-27 |
| Commit được kiểm | `9e20adb` (main) – "docs: add Phase 0 design documentation for Dragon World" |
| Phạm vi | `docs/` (MASTER_SPEC, ARCHITECTURE, DATABASE, PROTOCOL, ROADMAP, ASSUMPTIONS, ASSETS, DECISIONS D-01..D-38, LEGAL), `CLAUDE.md`, `README.md`, `.gitignore`, `.gitattributes` |
| Kế hoạch kiểm thử | [TEST_PLAN.md](TEST_PLAN.md) bản 0.2 (vòng 1), bản 0.3 (retest) |
| Retest | `53ab0cb` – "docs: fix phase 0 QA findings" (mục 10) |

Kết luận là **KHÔNG ĐẠT** vì còn 1 Blocker (phạm vi giới tính của GĐ1 chưa chốt) và 18 Major chưa được chấp nhận. Bộ tài liệu đã rất chi tiết và nhất quán ở phần lớn con số: hằng số vật lý, mạng, D-35, AOI, TTL, rate limit và bảng env đều khớp nhau giữa các file. Các lỗi còn lại tập trung vào ba chỗ: quyết định D-36 và D-38 chưa được áp hết vào ARCHITECTURE, MASTER_SPEC và ASSUMPTIONS; vài đoạn giả mã trong DATABASE lệch với D-12 và PROTOCOL; và ROADMAP thiếu tiêu chí cho ba mục trong phạm vi GĐ1.

---

## 1. Môi trường và cách làm

- **Không chạy code** (chưa có code). Không bật Docker, không chiếm cổng, không đụng DB. Chỉ đọc git (`status`, `log`, `ls-files`).
- **Đọc trực tiếp:** DECISIONS, LEGAL, README, `.gitattributes`, ROADMAP mục 1–3.1, PROTOCOL mục 1–5, 7.1–7.2, 8.2–8.3, 8b, 9, 10.1–10.5.
- **Đọc chéo có hỗ trợ:** ba người rà soát phụ (chỉ đọc) đối chiếu toàn văn ARCHITECTURE, DATABASE (phần GĐ1), MASTER_SPEC, ASSUMPTIONS, ASSETS và CLAUDE.md với DECISIONS và PROTOCOL. QA đã tự mở lại đúng dòng của **mọi** lỗi Blocker và Major, và kiểm mẫu phần lớn lỗi Minor.
- **Script của QA** (không cần dependency):
  - `node qa/static/copyright-scan.mjs`: quét bản quyền theo đúng cách so khớp ở [LEGAL.md](../LEGAL.md) mục 2–3.
  - `node qa/static/doc-refs.mjs`: kiểm 541 liên kết tương đối, 282 tham chiếu "mục/Phần" kèm liên kết, các tham chiếu `§` và toàn bộ mã D, A, AR, Q, P1, NT1, NTC, R1, AS, G, TC.
  - Kết quả lưu tại `qa/out/P0-9e20adb/` (thư mục bị bỏ qua bởi `qa/.gitignore`; chạy lại được bất kỳ lúc nào).
- **Tính lại bằng tay:** đỉnh nhảy 106,75 px (tích phân hình thang, 620 px/s, 1800 px/s², bước 50 ms). Ví dụ D-35 ở PROTOCOL mục 7.2:
  - Client nhanh 1,5 lần: vi phạm đầu khoảng giây 2,5, bị kick khoảng giây 11–12.
  - Nghẽn 400 ms: ngân sách lên 13.
  - Nghẽn 1 s: ngân sách lên 15.
  - Quãng đường tối đa trong 10 s: (200 + 5) × 11 = 2255 px, không vượt 2310 px.

  Tất cả khớp với tài liệu.

---

## 2. Nghiệm thu GĐ0 theo [ROADMAP.md](../ROADMAP.md) mục 2.1

| # | Điều kiện | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | Có đủ file ở cột "Module chính" của GĐ0; MASTER_SPEC giữ đủ Phần 1–24 | **Đạt** | `git ls-files`: đủ 9 file `docs/*`, `CLAUDE.md`, `.gitignore`, `.gitattributes`; MASTER_SPEC có 24 tiêu đề `## PHẦN n.` |
| 2 | Quét bản quyền theo LEGAL mục 2 và 5: 0 kết quả ngoài LEGAL.md | **Đạt** với tài liệu của đội dev | Danh sách A: 0; danh sách B ngoài đường dẫn repo: 0 (mục 3). Riêng file của QA có lỗi và đã tự sửa (mục 3.2) |
| 3 | Mọi liên kết tương đối và tham chiếu mục/Phần/mã trỏ tới chỗ có thật | **Đạt** | `doc-refs.mjs`: 0 liên kết hỏng, 0 mã không có định nghĩa. Có 1 tham chiếu của ASSUMPTIONS A-37 tới `TEST_PLAN mục 8.4`; QA giữ mục 8.4 trong bản 0.2 để tham chiếu này vẫn đúng |
| 4 | Repo chưa có code, `package.json`, lockfile | **Đạt** | `git ls-files` chỉ có tài liệu và hai file cấu hình git |
| 5 | Trưởng dự án duyệt bộ tài liệu | Chờ | Phụ thuộc việc xử lý các lỗi ở mục 6 |

Bốn điều kiện cơ học đều đạt. Kết luận KHÔNG ĐẠT đến từ nội dung tài liệu (mục 6), theo cách phân loại Prompt giao: Blocker là lỗi khiến đội dev làm sai hoặc QA không kiểm được GĐ1, Major là mâu thuẫn hoặc con số lệch, Minor là lỗi trình bày.

---

## 3. Quét bản quyền

### 3.1 Kết quả (commit `9e20adb`, working tree gồm cả `docs/qa/` và `qa/`)
| Danh sách | Cách so | Kết quả trên tài liệu của đội dev |
|---|---|---|
| A ([LEGAL.md](../LEGAL.md) mục 2) | Chuẩn hoá NFD, bỏ dấu, đ → d, không phân biệt hoa thường, bỏ `-`, `_`, `.` và mọi khoảng trắng kể cả xuống dòng, so chuỗi con; quét nội dung, tên file, thông điệp commit; chỉ bỏ qua `docs/LEGAL.md` | **0** |
| B (LEGAL mục 3: chữ viết tắt trùng tên thư mục repo) | Ranh giới từ và tách camelCase; chỉ chấp nhận trong đúng đường dẫn `D:\...` của repo | **0** ngoài đường dẫn; 1 lần hợp lệ (ARCHITECTURE:114, cây thư mục `D:\...`) |
| C (cảnh báo riêng của QA: tên riêng khác của tác phẩm gốc, mã hoá trong `qa/data/banned-words.json`) | Như A | 7 kết quả trong tài liệu dev, **đều là ghép chữ ngẫu nhiên khi bỏ khoảng trắng**: "tất cả di chuyển" (ARCHITECTURE:783, 785; PROTOCOL:786, 788), "hạ tầng ở handshake" (ASSUMPTIONS:183), "SPAM / ABUSE" (DATABASE:504), "dấu thành" (DATABASE:2299). Không phải vi phạm |

Danh sách A của QA khớp đúng bảng LEGAL mục 2 (script tự đối chiếu: thiếu 0, thừa 0).

### 3.2 Lỗi trong file của QA (đã tự sửa, không tính vào bug của đội dev)
- `docs/qa/TEST_PLAN.md` bản 0.1, góp ý G-26, viết thẳng chữ viết tắt bị hạn chế 5 lần (danh sách B), kèm đường dẫn clone `D:\<viết tắt>-qa`. Bản 0.2 đã bỏ chữ đó và đổi đường dẫn thành `D:\dw-qa\...`. Máy quét cũng được siết lại: chỉ chấp nhận đúng tên thư mục repo, không chấp nhận dạng có hậu tố.
- Bản nháp 0.2 có cụm "username" + từ tiếng Việt bắt đầu bằng "c" liền nhau, đúng loại bẫy LEGAL mục 5 đã cảnh báo; máy quét bắt được và QA đã viết lại câu. Sau khi sửa: A = 0, B = 0 trên toàn repo.

### 3.3 Duyệt thiết kế theo LEGAL mục 4
Sáu điều trong mục 4 đều được tránh:
- Linh Tộc không da xanh, không có râu ăng-ten.
- Huyết Tộc không đuôi, không tóc vàng dựng, không thiết bị đeo mắt.
- Biến hình Huyết Nộ màu đỏ, không có hào quang vàng hay đổi tóc.
- Không có vật phẩm hồi đầy tức thì, không có cơ chế thu thập ngọc để ước, không có viên nang.

Còn **một rủi ro**: preset Nhân Tộc tóc đen rối kèm võ phục cam (QA-P0-19).

---

## 4. Khả năng kiểm thử của ROADMAP GĐ1 (NT1-01..NT1-48)

| NT | Đo được? | Ghi chú của QA |
|---|---|---|
| NT1-01..NT1-07 | Có | NT1-05: lần chạy đầu `test:e2e` cần mạng để cài trình duyệt Playwright |
| NT1-08 | Có | Đổi IP bằng `127.0.0.1`, `[::1]`, IP LAN; ngưỡng ngắn qua env |
| NT1-09 | Có | — |
| NT1-10 | Có | "Dùng lại token cũ" mới chỉ phát hiện token ngay trước (QA-P0-11) |
| NT1-11, NT1-12 | Có | — |
| NT1-13 | **Một phần** | "Tên cấm bị chặn" chưa có danh sách và cách so (QA-P0-13, QA-P0-14) |
| NT1-14 | Có | — |
| NT1-15 | Có | Phạm vi giới tính chưa chốt (QA-P0-01) |
| NT1-16, NT1-17 | Có | Đỉnh nhảy 107 ± 2 px khớp tích phân hình thang |
| NT1-18 | Có | Công thức zoom trong ARCHITECTURE tự mâu thuẫn (QA-P0-07) |
| NT1-19 | Có | Mốc đo lệch câu chữ (QA-P0-30); nhánh `minLevel` chỉ kiểm được qua map fixture vì 2 portal thật có `minLevel` = 1 |
| NT1-20..NT1-25 | Có | — |
| NT1-26 | Có (dx); dy chỉ qua unit | 2 map cao 640/768 px, nhỏ hơn ngưỡng ra tầm 900 px; không phải lỗi, đã ghi ở TEST_PLAN mục 8.3 |
| NT1-27 | Có | — |
| NT1-28 | Có | Cần nêu điều kiện đo quãng đường (QA-P0-31) và cách gộp vi phạm (QA-P0-28); ARCHITECTURE lệch D-36 và PROTOCOL (QA-P0-05, QA-P0-06) |
| NT1-29 | Có | Không bao gồm từ chối handshake và đăng xuất (QA-P0-02, QA-P0-03) |
| NT1-30 | Có | Hành vi entity `LINKDEAD` rơi khỏi map dựa trên A-123 chưa chốt (QA-P0-18) |
| NT1-31 | Có | Không bao gồm "lưu khi người chơi thoát" (QA-P0-04) |
| NT1-32 | Có | Bộ đếm chat khi reconnect lệch giữa ARCHITECTURE và PROTOCOL (QA-P0-08) |
| NT1-33 | Có | — |
| NT1-34 | Có | Phần tử giới tính bị cấm, mâu thuẫn với phạm vi được giao (QA-P0-01) |
| NT1-35, NT1-36 | Có | Cảm ứng chỉ giả lập |
| NT1-37 | Có trên giả lập | Không có thiết bị thật (R1-05, G-29) |
| NT1-38..NT1-48 | Có | NT1-47 "khớp code" được QA kiểm bằng `doc-refs.mjs` và REG-02 |

**Thiếu tiêu chí so với phạm vi GĐ1:** QA-P0-02 (socket xác thực JWT: từ chối token thiếu/sai/hết hạn), QA-P0-03 (đăng xuất thu hồi phiên và kick socket, D-30), QA-P0-04 (lưu vị trí khi người chơi thoát). Các mục khác của phạm vi đều có NT tương ứng (bảng truy vết ở [TEST_PLAN.md](TEST_PLAN.md) mục 6).

---

## 5. Đối chiếu con số giữa các file

**Khớp nhau** (đã đối chiếu ở mọi file có nhắc tới):
- Tick 20 Hz / 50 ms; tile 32; hitbox 20×44; gravity 1800; chạy 220; đi bộ 110; nhảy 620 (đỉnh 106,75 px); rơi tối đa 900; air accel 1400; coyote và jump buffer 100 ms (2 tick).
- D-35: bucket 60 nạp 30/s, hàng đợi 20, 3 input/tick, ngân sách 25 bắt đầu 5, đứng chờ 10 tick, grace 2000 ms, gap 1000 ms.
- `MAP_READY_TIMEOUT_MS` 15 000; `PORTAL_COOLDOWN_MS` 1000; `MAP_INSTANCE_CAPACITY` 50; `MAX_INSTANCES_PER_MAP` 10.
- AOI 1000/700, ra tầm 1200/900, ô lưới 512; `dawn_village` 120×20 (3840 px ≥ 3 × 1200), `windy_meadow` 140×24.
- Snapshot 20/s, keyframe 20 tick; nội suy 100 ms; reconcile 0,5 / 64 / 100 ms; ping 2000 ms, burst 3; grace 10 s; autosave 10 s (≤ 2200 px khi sập).
- Bảng env D-17 và biến bổ sung (`MIN_CLIENT_VERSION`, `IDLE_TIMEOUT_MS`, `RL_CHAR_DELETE_PER_HOUR`, `RL_STATUS_PER_MIN_PER_IP`, `RL_API_PER_MIN_PER_IP`, `COOKIE_SECURE`) khớp giữa DECISIONS, PROTOCOL mục 4 và ARCHITECTURE mục 15.1.
- TTL 900 s / 30 ngày / 12 giờ; khoá 5 / 15 / 15; reset 30 phút; argon2id `m=19456,t=2,p=1`; cookie `dw_rt` `SameSite=Strict`, `Path=/api/auth`; body 16 KB; `auth:revoked:sid` 905 s.
- Chat 200 ký tự, 5 tin / 10 s; tên nhân vật 3–16, tối đa 3 nhân vật; chỉ số 3 tộc; ngoại hình 0..3 / 0..3 / 0..2; bảng EXP `50 × n × (n − 1)`, cấp tối đa 100.
- Băng thông 83 B + 20 B mỗi entity (9,4 KB/s với 20 người); bảng mã lỗi socket và REST; 8 lý do `kicked`.
- Lệnh `pnpm bootstrap` 4 bước; event `kicked`; scope `@dw/*`; tiêu đề README "Dragon World".

**Lệch:** xem các bug QA-P0-05..QA-P0-54 ở mục 6.

---

## 6. Danh sách bug

### 6.1 Tổng hợp

| Mã | Mức | Vị trí chính | Tóm tắt |
|---|---|---|---|
| QA-P0-01 | **Blocker** | ASSUMPTIONS:27 (A-01), :238 (Q-01); ROADMAP:195, :297 | Phạm vi GĐ1 được giao có "giới tính", tài liệu bỏ giới tính dựa trên giả định chưa chốt và còn cấm phần tử giới tính |
| QA-P0-02 | Major | ROADMAP:292 (NT1-29) | Không có tiêu chí nào cho việc socket từ chối token thiếu/sai/hết hạn, sai phiên bản, nhân vật không thuộc tài khoản |
| QA-P0-03 | Major | ROADMAP:292, :313 | D-30 (đăng xuất thu hồi phiên, kick socket) được truy vết tới NT1-29 nhưng NT1-29 không nhắc tới |
| QA-P0-04 | Major | ROADMAP:293–294 | Phạm vi "lưu vị trí khi thoát" không có tiêu chí |
| QA-P0-05 | Major | ARCHITECTURE:724 | Định nghĩa "chưa ở trong map" bỏ sót trường hợp D-36 |
| QA-P0-06 | Major | ARCHITECTURE:1257 | "Lỗi do client thì tính vi phạm" trái với PROTOCOL |
| QA-P0-07 | Major | ARCHITECTURE:369 và :1324 | Công thức zoom camera thiếu `× DPR` ở một chỗ |
| QA-P0-08 | Major | ARCHITECTURE:1035 | Bộ đếm chat theo socket, PROTOCOL nói theo PlayerEntity |
| QA-P0-09 | Major | ARCHITECTURE:933, :1360 và :455 | Client gửi lại `move:input` sau ack `map:ready` hay sau snapshot đầu |
| QA-P0-10 | Major | ARCHITECTURE:1020 và :761 | `ClockSync` có reset khi `resumed: true` hay không |
| QA-P0-11 | Major | DATABASE:589, :1455–1462; PROTOCOL:1377 | Chỉ phát hiện dùng lại refresh token ngay trước (N−1), D-12 yêu cầu phát hiện dùng lại nói chung |
| QA-P0-12 | Major | DATABASE:1464–1470; PROTOCOL:1377 | Xoay token trước khi kiểm bảo trì/khoá tài khoản, có thể thu hồi oan phiên |
| QA-P0-13 | Major | DATABASE:2294; PROTOCOL:1300 | `toCharacterName` trả cùng `null` nên không tách được `NAME_INVALID` và `NAME_RESERVED` |
| QA-P0-14 | Major | DATABASE:2294; DECISIONS:46 | Danh sách tên cấm và cách so chưa được đặc tả |
| QA-P0-15 | Major | DATABASE:2079–2084 | Không có quy tắc dọn DB/Redis cho phần Playwright của `test:e2e` |
| QA-P0-16 | Major | MASTER_SPEC:302, :527; ASSUMPTIONS:33 (A-07), :37 (A-11) | D-38 chưa được áp: vẫn ghi "đầy hết thì tạo instance mới", thiếu trần khu, cooldown, giới hạn thông báo |
| QA-P0-17 | Major | ASSUMPTIONS:156 (A-81) | "Rơi khỏi đáy map xử lý như chuyển map" mâu thuẫn D-38 "respawn giữ nguyên khu" |
| QA-P0-18 | Major | ASSUMPTIONS:253 (Q-16), :192 (A-123) | Câu hỏi "phải trả lời trước M3" chưa được chốt bằng D-xx |
| QA-P0-19 | Major | ASSETS:386, :250, :296–297 | Preset Nhân Tộc tóc đen rối + võ phục cam: rủi ro giống rõ rệt tác phẩm khác |
| QA-P0-20..54 | Minor | Mục 6.3 | Lỗi trình bày, câu chữ cũ, chi tiết thiếu |

### 6.2 Chi tiết Blocker và Major

#### QA-P0-01 – Phạm vi giới tính của GĐ1 chưa chốt (Blocker)
- **Test case / tiêu chí:** TC-P1-CHAR-01, TC-P1-UI-01; NT1-15, NT1-34
- **Môi trường:** commit `9e20adb`
- **Bước tái hiện:**
  1. Đọc phạm vi GĐ1 trưởng dự án giao cho QA: "Nhân vật: tạo (tên duy nhất, chủng tộc, **giới tính**, kiểu tóc, màu)".
  2. Đọc ASSUMPTIONS:27 (A-01 "GĐ1 không có giới tính"), ASSUMPTIONS:238 (Q-01 còn mở), ROADMAP:195 ("không có giới tính (A-01)") và ROADMAP:297 (NT1-34 cấm mọi phần tử cho "giới tính").
- **Kết quả mong đợi:** Phạm vi đã giao và tiêu chí nghiệm thu thống nhất; nếu bỏ một hạng mục của phạm vi thì có quyết định `D-xx`.
- **Kết quả thực tế:**
  - Hạng mục bị bỏ chỉ dựa trên giả định A-01 và câu hỏi mở Q-01, không có quyết định nào ở DECISIONS.
  - Lý do A-01 trích "chỉ đòi chọn giới tính 'nếu hệ thống hỗ trợ' (MASTER_SPEC Phần 4.5)", nhưng cụm này không có trong MASTER_SPEC; nó chỉ có trong chính A-01.
  - Đội dev sẽ làm không có giới tính và NT1-34 sẽ fail nếu có. Trưởng dự án nghiệm thu theo phạm vi đã giao thì GĐ1 thiếu hạng mục.
- **Gợi ý:** Trưởng dự án ra một quyết định `D-xx` mới, chọn một trong hai:
  - (a) xác nhận GĐ1 không có giới tính; sửa lý do của A-01 và đóng Q-01;
  - (b) thêm `bodyType`/giới tính vào `appearance` và cập nhật ROADMAP, PROTOCOL `Appearance`, ASSETS (số sprite).

  QA sẽ căn CHAR-01, CHAR-05, UI-01 theo quyết định.
- **Trạng thái:** Mở

#### QA-P0-02 – Thiếu tiêu chí cho xác thực socket (Major)
- **Test case / tiêu chí:** TC-P1-MP-01; NT1-29
- **Bước tái hiện:**
  1. Đọc phạm vi ROADMAP:205 ("Handshake ... và các mã `connect_error` ở PROTOCOL").
  2. Đọc 48 dòng NT1 (ROADMAP:264–311): không dòng nào nhắc `AUTH_INVALID`, `AUTH_EXPIRED`, `PROTOCOL_MISMATCH` hay `CHARACTER_NOT_FOUND` ở handshake.
- **Kết quả mong đợi:** Có NT cho phần "Socket.IO xác thực JWT" của phạm vi: thiếu token, sai chữ ký, `alg: none`, hết hạn, `sid` đã thu hồi, sai `protocolVersion`, `characterId` không thuộc tài khoản hoặc đã xoá → đúng mã ở PROTOCOL mục 2.2–2.3, không nhận event nào, polling cùng kết quả.
- **Kết quả thực tế:** Chỉ có test integration `gateway-handshake` trong danh sách test bắt buộc (ROADMAP:324), không có tiêu chí nghiệm thu.
- **Gợi ý:** Thêm một tiêu chí NT1 mới hoặc mở rộng NT1-29.
- **Trạng thái:** Mở

#### QA-P0-03 – D-30 (đăng xuất) không có trong tiêu chí (Major)
- **Test case / tiêu chí:** TC-P1-AUTH-11, TC-P1-AC-15; NT1-11, NT1-29
- **Bước tái hiện:**
  1. Đọc DECISIONS:85: D-30 nói đăng xuất, đặt lại mật khẩu hay ban thì socket bị `kicked` ngay.
  2. Đọc ROADMAP:313: "D-30 → NT1-11, NT1-29".
  3. Đọc NT1-11 (ROADMAP:274): chỉ có nhánh đặt lại mật khẩu. NT1-29 (ROADMAP:292): không có nhánh thu hồi phiên nào.
- **Kết quả mong đợi:** Có tiêu chí cho đăng xuất: refresh cũ → 401 `REFRESH_INVALID`, access token cũ → 401 `AUTH_INVALID` ngay, socket của phiên nhận `kicked SESSION_REVOKED` (PROTOCOL mục 5.15).
- **Kết quả thực tế:** Hành vi đăng xuất phía server không được nghiệm thu; truy vết chỉ đúng một nửa.
- **Gợi ý:** Bổ sung vào NT1-10 hoặc NT1-29.
- **Trạng thái:** Mở

#### QA-P0-04 – "Lưu vị trí khi thoát" không có tiêu chí (Major)
- **Test case / tiêu chí:** TC-P1-MP-13; NT1-30, NT1-31
- **Bước tái hiện:**
  1. Đọc phạm vi: "lưu vị trí định kỳ và khi thoát"; ROADMAP:211: "lưu khi đổi map/rời game".
  2. Đọc NT1-30 (ROADMAP:293): chỉ kiểm người khác thấy biến mất ≤ 1 s. NT1-31 (ROADMAP:294): chỉ kiểm server tắt hoặc sập.
- **Kết quả mong đợi:** Đăng xuất hoặc đóng tab rồi vào lại → đúng map, lệch ≤ 1 tile.
- **Kết quả thực tế:** Không tiêu chí nào kiểm vị trí sau khi người chơi tự thoát.
- **Gợi ý:** Thêm một vế vào NT1-30 hoặc NT1-31.
- **Trạng thái:** Mở

#### QA-P0-05 – ARCHITECTURE mục 9.1 bỏ sót trường hợp D-36 (Major)
- **Test case / tiêu chí:** TC-P1-AC-20; NT1-28
- **Bước tái hiện:** Đọc ARCHITECTURE:724 ("Chưa ở trong map ... trước `map:ready` đầu tiên của kết nối hoặc đang `LOADING`"), rồi DECISIONS:91 (D-36) và PROTOCOL:302.
- **Kết quả mong đợi:** Có cả trường hợp entity đã được server tự kích hoạt sau `MAP_READY_TIMEOUT_MS` nhưng `readyReceived = false`, khi đó `move:input` bị bỏ lặng lẽ.
- **Kết quả thực tế:** Đọc theo nghĩa đen, entity đó rơi vào nhánh "Đang `ACTIVE`", nên input của nó được xếp hàng.
- **Gợi ý:** Định nghĩa bằng cờ `readyReceived` như PROTOCOL mục 3.4.
- **Trạng thái:** Mở

#### QA-P0-06 – "Lỗi do client thì tính vi phạm" quá rộng (Major)
- **Test case / tiêu chí:** TC-P1-AC-12, TC-P1-CHAT-03, TC-P1-AC-13; NT1-28
- **Bước tái hiện:** Đọc ARCHITECTURE:1257, rồi PROTOCOL:289–294 và :304.
- **Kết quả mong đợi:** Đúng bảng PROTOCOL mục 3.3: `MAP_MISMATCH`, `CHAT_EMPTY`, `CHAT_TOO_LONG` không tính vi phạm; `move:input` trước `map:ready` không tính vi phạm.
- **Kết quả thực tế:** ARCHITECTURE nói mọi lỗi do client đều tính vi phạm. Làm theo câu này, người chơi gửi chat rỗng 10 lần sẽ bị kick.
- **Gợi ý:** Trỏ về cột "Tính vi phạm" của PROTOCOL mục 3.3.
- **Trạng thái:** Mở

#### QA-P0-07 – Công thức zoom camera tự mâu thuẫn (Major)
- **Test case / tiêu chí:** TC-P1-WLD-06; NT1-18
- **Bước tái hiện:** Đọc ARCHITECTURE:369 ("zoom = clamp(chiều cao viewport CSS / 640, 1, 3)"), rồi :1324 ("... × DPR") và :357 ("zoom camera ở mục 18 đã nhân DPR").
- **Kết quả mong đợi:** Một công thức duy nhất.
- **Kết quả thực tế:** Làm theo mục 6.4 thì trên màn DPR = 2, thế giới hiển thị bằng nửa kích thước.
- **Gợi ý:** Thêm `× DPR` ở mục 6.4 và ROADMAP:200.
- **Trạng thái:** Mở

#### QA-P0-08 – Bộ đếm rate limit chat: theo socket hay theo nhân vật (Major)
- **Test case / tiêu chí:** TC-P1-CHAT-04; NT1-32
- **Bước tái hiện:** Đọc ARCHITECTURE:1035 ("bộ đếm trong RAM theo socket (... chat 5/10 s ...)"), rồi PROTOCOL:516 và :1258 ("gắn với PlayerEntity nên không reset khi reconnect/resume").
- **Kết quả mong đợi:** Một quy tắc duy nhất.
- **Kết quả thực tế:** Nếu bộ đếm theo socket thì kết nối lại là được gửi thêm 5 tin.
- **Gợi ý:** ARCHITECTURE ghi "theo PlayerEntity" như PROTOCOL.
- **Trạng thái:** Mở

#### QA-P0-09 – Thời điểm client gửi lại `move:input` sau `map:enter` (Major)
- **Test case / tiêu chí:** TC-P1-AC-13, TC-P1-WLD-08; NT1-19, NT1-28
- **Bước tái hiện:** Đọc ARCHITECTURE:933 (sơ đồ trạng thái "LoadingMap --> Active: đã gửi map ready và nhận snapshot đầu") và :1360 (AR-08 "chỉ emit khi `connection === 'active'`"), rồi ARCHITECTURE:455 ("từ đây mới gửi lại move:input", ngay sau ack) và PROTOCOL:483.
- **Kết quả mong đợi:** Gửi lại sau ack `map:ready { ok: true }` (D-29).
- **Kết quả thực tế:** Hai mốc khác nhau (ack hay snapshot đầu). Chọn mốc snapshot thì client đứng yên thêm 1 tick, prediction lệch.
- **Gợi ý:** Sửa sơ đồ trạng thái mục 13.1 theo D-29.
- **Trạng thái:** Mở

#### QA-P0-10 – `ClockSync` có được khởi tạo lại khi resume không (Major)
- **Test case / tiêu chí:** TC-P1-NET-03; NT1-30
- **Bước tái hiện:** Đọc ARCHITECTURE:1020 ("`resumed: false` thì reset toàn bộ (registry, prediction, `ClockSync`)", ngụ ý `resumed: true` thì giữ), rồi ARCHITECTURE:761 ("luôn khởi tạo lại `ClockSync`") và PROTOCOL:547.
- **Kết quả mong đợi:** Một quy tắc. PROTOCOL nói luôn khởi tạo lại vì server có thể đã restart.
- **Kết quả thực tế:** Mâu thuẫn trong cùng ARCHITECTURE.
- **Gợi ý:** Sửa câu ở mục 13.5.
- **Trạng thái:** Mở

#### QA-P0-11 – Chỉ phát hiện dùng lại refresh token N−1 (Major)
- **Test case / tiêu chí:** TC-P1-AUTH-10; NT1-10
- **Bước tái hiện:** Đọc DECISIONS:43 (D-12: "phát hiện dùng lại thì thu hồi cả họ token"), rồi DATABASE:589 (`prevTokenHash` chỉ là "token ngay trước"), DATABASE:1455–1462 và PROTOCOL:1377 ("Token khớp `prevTokenHash`").
- **Kết quả mong đợi:** Token của họ đã bị xoay qua (bất kể bao nhiêu vòng) mà bị trình lại thì thu hồi cả phiên.
- **Kết quả thực tế:** Kẻ trộm giữ token cách 2 vòng trở lên chỉ nhận 401; phiên không bị thu hồi, chủ tài khoản không biết.
- **Gợi ý:** Hoặc lưu toàn bộ hash đã dùng của phiên (hoặc một bộ lọc theo `sid`), hoặc ghi rõ giới hạn này thành quyết định mới thay một phần D-12.
- **Trạng thái:** Mở

#### QA-P0-12 – Xoay refresh token trước khi kiểm bảo trì/khoá tài khoản (Major)
- **Test case / tiêu chí:** TC-P1-AUTH-17, TC-P1-AUTH-10; NT1-10, NT1-12
- **Bước tái hiện:** Đọc DATABASE:1464–1470: chỉ kiểm `revokedAt`/`expiresAt` rồi `updateMany` xoay token ngay. Đọc PROTOCOL:1377: refresh trả 503 `MAINTENANCE` "giữ nguyên phiên để dùng lại sau bảo trì".
- **Kết quả mong đợi:** Khi trả 503 thì token cũ vẫn dùng được, hoặc phản hồi 503 kèm `Set-Cookie` mới.
- **Kết quả thực tế:** Làm theo giả mã, server đã xoay token rồi mới trả 503 mà không gửi cookie mới. Lần refresh sau khi hết bảo trì trình token cũ, khớp `prevTokenHash`, bị coi là dùng lại và cả phiên bị thu hồi.
- **Gợi ý:** Kiểm `MAINTENANCE_MODE` và `BANNED` trước khi xoay, hoặc luôn gửi cookie mới.
- **Trạng thái:** Mở

#### QA-P0-13 – Không tách được `NAME_INVALID` và `NAME_RESERVED` (Major)
- **Test case / tiêu chí:** TC-P1-CHAR-03; NT1-13
- **Bước tái hiện:** Đọc DATABASE:2294 (`toCharacterName` trả `null` cho cả sai luật và tên dành riêng), rồi PROTOCOL:1300.
- **Kết quả mong đợi:** Hai mã lỗi khác nhau như PROTOCOL.
- **Kết quả thực tế:** Hàm dùng chung không trả lý do.
- **Gợi ý:** Trả `{ ok: false, code }`.
- **Trạng thái:** Mở

#### QA-P0-14 – Danh sách tên cấm chưa được đặc tả (Major)
- **Test case / tiêu chí:** TC-P1-CHAR-03, TC-P1-CHAR-15; NT1-13
- **Bước tái hiện:** Đọc DECISIONS:46 ("có danh sách tên cấm"), DATABASE:2294 (`isReservedName(name)` chạy trên tên chưa lowercase; chú thích chỉ có ví dụ), ROADMAP:276 (NT1-13 "tên cấm bị chặn").
- **Kết quả mong đợi:** Có danh sách (hoặc file) cụ thể; cách so (không phân biệt hoa thường? so nguyên tên hay chuỗi con? có bỏ dấu không?); quyết định có chặn từ cấm của LEGAL trong tên người chơi không.
- **Kết quả thực tế:** QA không viết được kết quả mong đợi chính xác cho NT1-13.
- **Gợi ý:** Ghi vào DATABASE mục 11.5 hoặc PROTOCOL mục 10.5; nên so trên `nameNormalized` và chặn cả danh sách A của LEGAL.
- **Trạng thái:** Mở

#### QA-P0-15 – Thiếu quy tắc dọn dữ liệu cho phần Playwright của `test:e2e` (Major)
- **Test case / tiêu chí:** TC-P1-BLD-04, TC-P1-BLD-07; NT1-05
- **Bước tái hiện:** Đọc DATABASE:2079–2084: `globalSetup` và `TRUNCATE` chỉ cho Vitest integration. Đọc DECISIONS:25 (Playwright tự bật server bằng `webServer`) và ROADMAP:268 (`pnpm test` 3 lần liên tiếp đều pass).
- **Kết quả mong đợi:** Có quy tắc reset `dragonworld_test` và Redis `/1` trước khi Playwright chạy, gồm cả seed tối thiểu (điều khoản, thông báo).
- **Kết quả thực tế:** Lần chạy thứ 2 và 3 có thể vướng tài khoản hoặc tên nhân vật còn lại, hoặc rate limit trong Redis `/1`.
- **Gợi ý:** Thêm `globalSetup` cho Playwright, dùng chung hàm reset.
- **Trạng thái:** Mở

#### QA-P0-16 – D-38 chưa được áp vào MASTER_SPEC và A-07/A-11 (Major)
- **Test case / tiêu chí:** TC-P1-WLD-14, TC-P1-WLD-15; NT1-19
- **Bước tái hiện:** Đọc MASTER_SPEC:527 ("đầy hết thì tạo instance mới"), MASTER_SPEC:302 (chỉ nhánh `minLevel`), ASSUMPTIONS:37 (A-11, cùng câu) và :33 (A-07), rồi DECISIONS:93 (D-38).
- **Kết quả mong đợi:** Có trần `MAX_INSTANCES_PER_MAP` (khu đầy hết thì đẩy lùi + `system:notice` tối đa 1 lần mỗi `PORTAL_COOLDOWN_MS`), có cooldown sau `map:enter` không làm gì; dẫn chiếu D-38.
- **Kết quả thực tế:** MASTER_SPEC Phần 5 và 14 cùng A-07, A-11 vẫn mô tả số khu không giới hạn và không nhắc D-38.
- **Gợi ý:** Cập nhật hai Phần và đánh dấu A-07, A-11 "(thay một phần bằng D-38)".
- **Trạng thái:** Mở

#### QA-P0-17 – A-81 mâu thuẫn D-38 về respawn (Major)
- **Test case / tiêu chí:** TC-P1-WLD-05, TC-P1-WLD-17; NT1-19
- **Bước tái hiện:** Đọc ASSUMPTIONS:156 (A-81 "Rơi khỏi đáy map xử lý như chuyển map tới chính map đó"), rồi DECISIONS:93 ("Respawn ... giữ nguyên khu đang ở").
- **Kết quả mong đợi:** Respawn giữ `instanceId`.
- **Kết quả thực tế:** "Như chuyển map" nghĩa là xếp khu lại theo A-11, nên có thể chuyển người chơi sang khu khác.
- **Gợi ý:** Sửa A-81 và dẫn chiếu D-38.
- **Trạng thái:** Mở

#### QA-P0-18 – Q-16 / A-123 chưa được chốt (Major)
- **Test case / tiêu chí:** TC-P1-NET-03, TC-P1-MP-09; NT1-30
- **Bước tái hiện:** Đọc ASSUMPTIONS:253 (Q-16 "Cần trả lời: trước khi code vòng tick ở GĐ1 (mốc M3)") và :192 (A-123 "chờ trưởng dự án xác nhận"). DECISIONS:95 chỉ nêu A-122 ý 2–6 là đã đồng ý.
- **Kết quả mong đợi:** Có `D-xx` cho hành vi entity `LINKDEAD` rơi khỏi đáy map hoặc chạm portal, vì NT1-30 dựa vào việc entity này rơi.
- **Kết quả thực tế:** PROTOCOL:901 và ARCHITECTURE:601 đã mô tả theo A-123, nhưng chưa được duyệt.
- **Gợi ý:** Trưởng dự án duyệt A-123 thành `D-xx`.
- **Trạng thái:** Mở

#### QA-P0-19 – Rủi ro bản quyền ở preset Nhân Tộc (Major)
- **Test case / tiêu chí:** TC-P1-IP-07; NT1-44
- **Bước tái hiện:** Đọc ASSETS:386 ("Duyệt riêng preset Nhân Tộc `char_human_h2_c0_o1` (tóc rối tự nhiên, đen than, võ phục cam đất) trước khi chốt"), ASSETS:250 (ràng buộc chỉ cấm áo lót/đai xanh lam và tóc dựng) và ASSETS:296–297 (võ phục cam là `outfitColor` 1 của Nhân Tộc). Đối chiếu LEGAL mục 1.2 và mục 4 ("không thiết kế nhân vật ... giống rõ rệt tác phẩm khác").
- **Kết quả mong đợi:** Không preset nào chọn được ở GĐ1 mà tổ hợp hình dáng chính (người, võ sĩ, tóc đen ngắn rối, võ phục cam) giống rõ rệt nhân vật chính của tác phẩm khác.
- **Kết quả thực tế:**
  - Chính ASSETS đã nhận ra rủi ro nhưng hẹn duyệt "trước khi chốt" (cuối GĐ1, Q-04).
  - Người chơi chọn được tổ hợp này ngay từ màn tạo nhân vật GĐ1.
  - Đây là rủi ro thiết kế, chưa phải vi phạm; ghi Major để trưởng dự án quyết trước khi đội dev vẽ placeholder.
- **Gợi ý:** Đổi `outfitColor` 1 của Nhân Tộc sang màu khác cam, hoặc không cho tóc đen đi với võ phục cam; quyết bằng `D-xx` ngay ở GĐ1.
- **Trạng thái:** Mở

### 6.3 Minor

| Mã | Vị trí | Thực tế | Mong đợi / gợi ý |
|---|---|---|---|
| QA-P0-20 | ARCHITECTURE:587 | Handler `map:ready` "chỉ đổi vòng đời sang `ACTIVE`, cho socket vào room, đặt lại `view` và bật `activationPending`" | Thêm `readyReceived = true` và tắt cờ `LINKDEAD` như PROTOCOL:501 |
| QA-P0-21 | ARCHITECTURE:376, :379 | Chỉ nói ngừng gửi `move:input` khi nhận `map:enter` | Ngừng cả `chat:send` (PROTOCOL:569, D-36) |
| QA-P0-22 | ARCHITECTURE:1001 | Dòng `AUTH_INVALID`: "Refresh đúng 1 lần rồi thử lại" nhưng cột tự kết nối lại ghi "Không" | Thống nhất với PROTOCOL:147 |
| QA-P0-23 | ARCHITECTURE:989 | Danh sách "phiên bị thu hồi" thiếu trường hợp dùng lại refresh token | Thêm `TOKEN_REUSE` (PROTOCOL:1377) |
| QA-P0-24 | ARCHITECTURE:402–404 | Sơ đồ refresh rồi gọi `GET /api/auth/me` để lấy tài khoản | Refresh đã trả `account` (PROTOCOL:1374, D-27); sửa sơ đồ |
| QA-P0-25 | ARCHITECTURE:1256, :1364 (AR-12) | "cần thêm mã `SERVICE_UNAVAILABLE` vào `ApiErrorCode`" | PROTOCOL:1321 đã có; bỏ câu cũ |
| QA-P0-26 | ARCHITECTURE:1198 | Tên log cố định `session.kicked` | Trùng gần với audit `session.kick` (ARCHITECTURE:1040, PROTOCOL:315) và tên event cũ; dùng một tên |
| QA-P0-27 | ARCHITECTURE:883 | Lua "ZREMRANGEBYSCORE + ZCARD + ZADD" | Thêm `PEXPIRE` như PROTOCOL:1252 |
| QA-P0-28 | PROTOCOL:316 | "vi phạm `RATE_LIMITED` và `INPUT_OVER_BUDGET` của cùng một event chỉ tính tối đa 1 lần mỗi 1000 ms": chưa rõ trần chung hay riêng từng mã | Ghi rõ. Trần chung thì flood bị kick khoảng giây 9, riêng từng mã thì khoảng giây 5,5; NT1-28 chỉ đòi "trước 10 s" nên cả hai đều đạt, nhưng test nên biết con số đúng |
| QA-P0-29 | PROTOCOL:287 | `PAYLOAD_TOO_LARGE` ghi "Tính vi phạm: Có", trong khi transport bị đóng và bộ đếm thuộc socket (đặt lại khi kết nối mới) | Ghi "Không (transport đóng; vòng lặp chặn bằng D-28)" |
| QA-P0-30 | ROADMAP:282 (NT1-19) | Câu chữ: "từ lúc server phát hiện chạm portal"; cách đo: `fadeInDoneAt − mapEnterAt` (mốc client nhận `map:enter`) | Đổi câu chữ cho khớp cách đo |
| QA-P0-31 | ROADMAP:291 (NT1-28) | Đo "quãng đường ngang ≤ 2310 px" trong 10 s nhưng không nêu điểm xuất phát; tường biên có thể chặn trước khi hết 10 s, làm phép đo đúng một cách vô nghĩa | Ghi rõ map (`windy_meadow` 4480 px), điểm xuất phát sát biên, hoặc đo theo vị trí từng tick |
| QA-P0-32 | DATABASE:2293; PROTOCOL:1408 | DATABASE không `trim`, PROTOCOL có; zod `.min/.max` đếm UTF-16 code unit, regex và `VarChar` đếm code point | Thống nhất một chỗ chuẩn hoá và một cách đếm |
| QA-P0-33 | DATABASE:2290, :630 | `\p{L}`/`\p{N}` nhận mọi hệ chữ và chữ số như `²`, `Ⅻ` (mở đường giả mạo tên dành riêng bằng chữ giống nhau); `toLowerCase` có thể làm tên dài ra (ví dụ `İ`) và vượt `VarChar(16)` → 500 | Giới hạn bộ chữ theo D-15 ("chữ có dấu tiếng Việt") hoặc ghi rõ; kiểm độ dài sau lowercase |
| QA-P0-34 | DATABASE:2113; ARCHITECTURE:878 | Không nói cửa sổ 15 phút đếm sai mật khẩu là cố định (TTL đặt ở lần sai đầu) hay trượt | Ghi rõ (ARCHITECTURE nói đặt ở lần sai đầu) |
| QA-P0-35 | DATABASE:2261 | `saveOffsetTick = hash(characterId) % 200` hardcode 200, không nêu hàm băm; ARCHITECTURE:698 dùng `fnv1a32(...) % SAVE_SLOTS` | Suy số slot từ `AUTOSAVE_INTERVAL_MS / TICK_MS`, nêu hàm băm |
| QA-P0-36 | DATABASE:2255 và :2273–2277 | Bảng nói `*_points`, `last_login_at` do RAM giữ và được autosave; giả mã `saveRuntimeState` không ghi các cột đó | Thống nhất |
| QA-P0-37 | DATABASE:55 và :555 | Câu "NULL khi xoá mềm" áp cho cả `usernameNormalized`, nhưng cột này không null và tài khoản không có xoá mềm | Chỉ áp cho `nameNormalized` |
| QA-P0-38 | DATABASE:1433; PROTOCOL:1352 | Nói username "giữ nguyên dạng nhập", `username_normalized` = lowercase; regex chỉ cho chữ thường nên hai cột luôn bằng nhau | Ghi rõ "username luôn chữ thường" hoặc nới regex |
| QA-P0-39 | DATABASE:2194, :2213 | `SEED_BOT_COUNT` 1–999; mẫu D-20 là `bot001…bot0NN` (tối đa 99) | Giới hạn 99 hoặc sửa mẫu tên |
| QA-P0-40 | DATABASE:9, :2037 | Không trích D-34, D-37; `level` chỉ có `CHECK (level >= 1)`, không có trần 100 và không nói `level` phải khớp `exp` | Bổ sung |
| QA-P0-41 | DATABASE:2300; PROTOCOL:1418 | DATABASE mô tả xoá mềm trước, gỡ nhân vật online sau; PROTOCOL: `kicked CHARACTER_DELETED`, lưu, gỡ, rồi mới xoá mềm | Theo thứ tự của PROTOCOL |
| QA-P0-42 | DATABASE:1436; PROTOCOL:1340, :1342 | Mỗi lần xoay, cookie lại được đặt `Max-Age` 30 ngày, trong khi hạn phiên phía server là tuyệt đối | Đặt `Max-Age` bằng thời gian còn lại |
| QA-P0-43 | DATABASE:1438 | Quy tắc "yêu cầu token mới thì vô hiệu token cũ" (dùng lại `usedAt`) chỉ có ở DATABASE | Ghi vào PROTOCOL mục 10.5 để test biết kết quả mong đợi |
| QA-P0-44 | DATABASE:2148 | Bảo trì "chặn đăng nhập REST và kết nối game"; PROTOCOL còn chặn `register` và `refresh` (503) | Bổ sung |
| QA-P0-45 | DATABASE:1434, :2126 | Kênh `admin:kick` được nhắc nhưng bảng key mục 10.1 chỉ có `admin:broadcast` | Thêm dòng (GĐ8) |
| QA-P0-46 | DATABASE:81–93, :590 | Sơ đồ ER thiếu `rotation_count`, `created_at` (`auth_sessions`), `password_changed_at` (`accounts`) | Bổ sung hoặc ghi "rút gọn" |
| QA-P0-47 | MASTER_SPEC:696 | "Redis cửa sổ trượt `rl:{scope}:{key}`; ngưỡng REST và socket": ngụ ý event socket cũng dùng Redis | Event socket dùng bộ đếm RAM / token bucket (PROTOCOL:1252, D-35) |
| QA-P0-48 | MASTER_SPEC:647 | "nút toàn màn hình" không điều kiện | Chỉ hiện khi `document.fullscreenEnabled` (NT1-34, A-92), nếu không sẽ là nút giả trên iOS |
| QA-P0-49 | ASSUMPTIONS:40 (A-14) | "Trưởng dự án đã xác nhận" phạm vi âm thanh GĐ1 nhưng không có `D-xx` (A-69: chỉ thành quyết định khi có mã) | Cấp `D-xx` hoặc sửa câu |
| QA-P0-50 | MASTER_SPEC:278; ASSETS:222 | `parallaxFar`, `parallaxNear` là texture key (ASSETS) nhưng đứng cạnh hệ số cuộn (MASTER:269) | Ghi rõ kiểu để validator dùng chung (NT1-16) kiểm đúng |
| QA-P0-51 | MASTER_SPEC:693 | `pnpm db:backup` xếp ở GĐ1 | CLAUDE.md:65, A-85: từ GĐ3 |
| QA-P0-52 | MASTER_SPEC:34, :814 | "session chính đặt vào repo sau khi người dùng duyệt" | `CLAUDE.md` đã có trong repo; cập nhật câu |
| QA-P0-53 | README:8 | "Giai đoạn 0, đã xong phần tài liệu" | ASSUMPTIONS:7, MASTER_SPEC:814: "chờ trưởng dự án duyệt"; thống nhất |
| QA-P0-54 | CLAUDE.md:65 | `pnpm bots --count 20 --map dawn_village` | Lệnh nghiệm thu NT1-38 có thêm `--duration 300 --spread 600` |

---

## 7. Cập nhật kế hoạch kiểm thử

[TEST_PLAN.md](TEST_PLAN.md) lên bản 0.2 (201 case, trước là 173):
- **Tên và hằng số thật:**
  - Dùng đúng tên event (`move:input`, `map:ready`, `chat:send`, `time:ping`, `kicked`, `error`...), mã lỗi socket/REST, hằng số PROTOCOL mục 4 và D-17.
  - Thêm cột NT cho mọi case và ma trận NT1-01..NT1-48 → TC.
- **AC-05/06 viết lại theo D-35:**
  - AC-05 kiểm lớp 1 (token bucket, đợt dồn 60 là hợp lệ).
  - AC-06 kiểm lớp 2 (ngân sách, ≤ 2310 px, client nhanh 1,5 lần bị kick khoảng giây 11–12, đo ở `windy_meadow`).
- **Case mới theo quyết định:**
  - D-35: AC-19 (đứng chờ tối đa 10 tick rồi rơi), AC-21 (không tích ngân sách), AC-22 (tràn hàng đợi).
  - D-36: AC-20 (`readyReceived`, `MAP_READY_TIMEOUT_MS`).
  - D-38: WLD-14..17 (cooldown, map đích đầy, `minLevel`, respawn giữ khu).
  - D-30: AC-15 viết lại, AUTH-11 (đăng xuất kick `SESSION_REVOKED`).
  - Thêm D-02/D-03/D-21/D-37 và các NT chưa có case: SET-14, SET-15, HUD-03, HUD-07, HUD-08, UI-06, NET-09, MOB-11, CHAT-11, MP-19..21, PERF-08, IP-07, IP-08.
- **G-01..G-29:** cả 29 góp ý của bản 0.1 được đánh dấu đã xử lý bằng D-xx nào (TEST_PLAN mục 8.1).
- **ID ổn định:** giữ mọi ID cũ vì ROADMAP, PROTOCOL, ASSUMPTIONS, DECISIONS đang trỏ tới chúng; giữ mục 2.3, 3.1, 8 và 8.4 mà tài liệu dev tham chiếu.
- **Script mới trong `qa/`:** `qa/static/copyright-scan.mjs`, `qa/static/doc-refs.mjs`, `qa/data/banned-words.json`, `qa/.gitignore`.

---

## 8. Rủi ro còn lại và việc chưa làm

- Ba người rà soát phụ đọc toàn văn ARCHITECTURE, DATABASE (phần GĐ1), MASTER_SPEC, ASSUMPTIONS, ASSETS. QA tự kiểm lại mọi Blocker, Major và phần lớn Minor theo dòng. Phần DATABASE cho GĐ2–GĐ9 (mô hình sau GĐ1, chống dupe vật phẩm, giao dịch) chỉ được đọc lướt về quy ước, **chưa** được đối chiếu chi tiết, vì ngoài phạm vi GĐ1.
- Phần PROTOCOL mục 6 (delta, keyframe), 7.3–7.6 (đồng bộ đồng hồ, nội suy, reconciliation) và 12–13 được người rà soát ARCHITECTURE đối chiếu; QA chưa tự đọc hết từng dòng.
- `doc-refs.mjs` kiểm anchor theo cách tạo slug của GitHub; với tiêu đề có ký tự đặc biệt hiếm, kết quả có thể khác trình hiển thị khác.
- Dependency cho `qa/` (`socket.io-client`, `@playwright/test`) chờ trưởng dự án duyệt ([TEST_PLAN.md](TEST_PLAN.md) mục 7.2) trước khi QA viết script socket và e2e ở GĐ1.

## 9. Dọn dẹp

- Không bật tiến trình, container hay cổng nào. Không đụng DB.
- File QA tạo hoặc sửa (chưa commit, QA không commit):
  - `docs/qa/TEST_PLAN.md` (0.2)
  - `docs/qa/PHASE-0-REPORT.md`
  - `qa/.gitignore`
  - `qa/data/banned-words.json`
  - `qa/static/copyright-scan.mjs`
  - `qa/static/doc-refs.mjs`
- Kết quả chạy script nằm ở `qa/out/P0-9e20adb/` (bị bỏ qua bởi `qa/.gitignore`).

---

## 10. Retest 53ab0cb

**KẾT LUẬN RETEST P0: KHÔNG ĐẠT – còn mở 0, mới 10 (2 Major, 8 Minor).**

Cả 54 lỗi của vòng 1 đã đóng, và các quyết định D-39..D-43 được áp nhất quán ở gần như mọi chỗ: định dạng refresh token, thứ tự kiểm khi refresh, giới tính, bảng màu, tên cấm, `LINKDEAD`. Kết luận vẫn là KHÔNG ĐẠT, theo đúng quy tắc mục 4.2 của TEST_PLAN, vì bản sửa sinh ra 2 lỗi Major:
- **QA-P0-55:** đoạn code mẫu của client gửi token rỗng khi refresh thất bại vì bất kỳ lý do nào. Làm theo đoạn này, người chơi bị đăng xuất khi server đang bảo trì hoặc gặp lỗi hạ tầng.
- **QA-P0-56:** handshake bị từ chối với `ACCOUNT_BANNED`, `SERVER_FULL` hoặc `INTERNAL` chưa có tiêu chí NT nào.

Cả hai sửa nhanh được trong cùng commit đưa D-44 và D-45 vào tài liệu. Nếu trưởng dự án chấp nhận để sửa sau thì có thể ghi **ĐẠT CÓ NGOẠI LỆ**.

### 10.1 Môi trường và cách làm
- **Môi trường:**
  - Bản clone sạch `git clone D:\nro` vào thư mục tạm trong scratchpad của QA, `checkout 53ab0cb`.
  - **Không đọc working tree của `D:\nro`**, vì đội dev đang làm GĐ1 mốc M1. Không bật Docker, không chiếm cổng, không đụng DB.
  - `docs/qa/` và `qa/` tại `53ab0cb` giống hệt bản QA đã giao ở `18d23dc`: đội dev không sửa file của QA (D-21).
- **Cách kiểm:**
  - QA tự kiểm từng lỗi QA-P0-01..54 tại đúng chỗ đã báo.
  - Hai người rà soát phụ chỉ đọc toàn bộ diff `9e20adb..53ab0cb` (khoảng 1 570 dòng thêm ở tài liệu dev), chia theo nhóm file, để tìm lỗi mới. QA đã tự mở lại đúng dòng của mọi lỗi mới trước khi ghi vào báo cáo.

### 10.2 Chạy lại script và nghiệm thu GĐ0
| Kiểm tra | Kết quả tại `53ab0cb` |
|---|---|
| `copyright-scan.mjs --repo <clone>` | Danh sách A: **0**; danh sách B ngoài đường dẫn repo: **0**; danh sách A của QA khớp LEGAL mục 2 (thiếu 0, thừa 0); danh sách C: 12 kết quả, đều là ghép chữ ngẫu nhiên khi bỏ khoảng trắng (cùng loại với mục 3.1) |
| `doc-refs.mjs --repo <clone>` | **0** liên kết hỏng, **0** mã không có định nghĩa (D-01..D-43, A 131 mã, Q 17, NT1-01..51, TC 201 ở bản QA tại commit) |
| Nghiệm thu GĐ0, điều 1–4 (mục 2) | Vẫn **Đạt**: đủ file, quét sạch, tham chiếu đúng, chưa có code (commit chỉ sửa tài liệu) |

Sau khi chép TEST_PLAN 0.3 vào bản clone, `doc-refs` báo D-44 và D-45 "chưa có định nghĩa" ở các file của QA (`docs/qa/TEST_PLAN.md` và mục 10 của báo cáo này, tổng 27 chỗ). Đây là điều đã biết trước: hai quyết định này đã được chốt nhưng chưa có trong `53ab0cb`, và cảnh báo sẽ tự hết khi chúng vào DECISIONS.
### 10.3 Trạng thái QA-P0-01..54 tại `53ab0cb`

Vị trí ghi theo file tại `53ab0cb`.

| Mã | Mức (vòng 1) | Trạng thái | Bằng chứng |
|---|---|---|---|
| QA-P0-01 | Blocker | Đóng | D-40 (DECISIONS:95); A-01 đánh dấu bị bác (ASSUMPTIONS:27), Q-01 đã trả lời (ASSUMPTIONS:246); ROADMAP:195 có `gender MALE\|FEMALE`; NT1-34 (ROADMAP:297) không còn cấm phần tử giới tính, nút "Nam"/"Nữ" là phần tử thật; PROTOCOL:415 `Appearance.gender`, PROTOCOL:1434 zod `z.enum(['MALE', 'FEMALE'])`; câu trích sai MASTER_SPEC 4.5 đã bỏ |
| QA-P0-02 | Major | Đóng | NT1-49 (ROADMAP:312): đủ các nhánh `AUTH_INVALID`, `AUTH_EXPIRED`, `PROTOCOL_MISMATCH`, `CHARACTER_NOT_FOUND`, cả polling |
| QA-P0-03 | Major | Đóng | NT1-50 (ROADMAP:313); truy vết D-30 → NT1-11, NT1-29, NT1-50 (ROADMAP:316) |
| QA-P0-04 | Major | Đóng | NT1-51 (ROADMAP:314): 3 cách thoát, ≤ 1 tile, ghi DB ≤ 1 s |
| QA-P0-05 | Major | Đóng | ARCHITECTURE:725 định nghĩa bằng `readyReceived = false` (D-36) |
| QA-P0-06 | Major | Đóng | ARCHITECTURE:1259 trỏ cột "Tính vi phạm" của PROTOCOL mục 3.3, nêu rõ các mã không tính vi phạm |
| QA-P0-07 | Major | Đóng | `× DPR` ở ARCHITECTURE:370, ROADMAP:200, MASTER_SPEC:290, khớp ARCHITECTURE:1326 |
| QA-P0-08 | Major | Đóng | ARCHITECTURE:1036: chat 5/10 s theo `PlayerEntity` |
| QA-P0-09 | Major | Đóng | ARCHITECTURE:934 ("nhận ack map ready ok true theo D-29") và AR-08 (ARCHITECTURE:1362) |
| QA-P0-10 | Major | Đóng | ARCHITECTURE:1021: luôn khởi tạo lại `ClockSync` |
| QA-P0-11 | Major | Đóng | D-43 (DECISIONS:98); PROTOCOL:1395 (bước 4: `gen < currentGen` ở mọi thế hệ → thu hồi); DATABASE:1443, :1482; không còn `prevTokenHash` ở bất kỳ tài liệu nào |
| QA-P0-12 | Major | Đóng | PROTOCOL:1397 (bước 6: kiểm `BANNED`/bảo trì trước, không xoay, không `Set-Cookie`); PROTOCOL 10.4 dòng "Xoay vòng". Cách hiểu "khoá tài khoản = `BANNED`" chờ D-44 (Q-17, ASSUMPTIONS:262) |
| QA-P0-13 | Major | Đóng | DATABASE:2354 `toCharacterName` trả `{ ok: false, code: 'NAME_INVALID' \| 'NAME_RESERVED' }`; PROTOCOL:1301 |
| QA-P0-14 | Major | Đóng | D-42 (DECISIONS:97); DATABASE:2372 danh sách khớp nguyên tên + mẫu `bot` + số; lớp 2 Danh sách A dạng base64, có unit test đối chiếu LEGAL |
| QA-P0-15 | Major | Đóng | DATABASE:2131: `globalSetup` của Playwright dùng `DATABASE_URL_TEST` và Redis `/1`, reset trước khi chạy |
| QA-P0-16 | Major | Đóng | MASTER_SPEC:302, :527 (trần `MAX_INSTANCES_PER_MAP` = 10, đẩy lùi); A-07 (ASSUMPTIONS:33), A-11 (ASSUMPTIONS:37) cập nhật theo D-38 |
| QA-P0-17 | Major | Đóng | A-81 (ASSUMPTIONS:158): respawn về spawn `default` của chính khu |
| QA-P0-18 | Major | Đóng | D-39 (DECISIONS:94); A-123 (ASSUMPTIONS:196) và Q-16 (ASSUMPTIONS:261) ghi đã trả lời bằng D-39 |
| QA-P0-19 | Major | Đóng | D-41 (DECISIONS:96); ASSETS:319–321 không còn màu cam ở trang phục Nhân Tộc; ASSETS:260, :273, :409; LEGAL:45 quy tắc chung cho mọi tộc |
| QA-P0-20 | Minor | Đóng | ARCHITECTURE:588 có `readyReceived = true` và tắt cờ `LINKDEAD` |
| QA-P0-21 | Minor | Đóng | ARCHITECTURE:377 ngừng cả `chat:send` |
| QA-P0-22 | Minor | Đóng | ARCHITECTURE:1002 thống nhất với PROTOCOL mục 2.3 |
| QA-P0-23 | Minor | Đóng | ARCHITECTURE:990 có `TOKEN_REUSE` |
| QA-P0-24 | Minor | Đóng | ARCHITECTURE mục 7.a (từ dòng 387) không còn gọi `GET /api/auth/me` sau refresh |
| QA-P0-25 | Minor | Đóng | Không còn câu "cần thêm mã" trong ARCHITECTURE; `SERVICE_UNAVAILABLE` dùng như mã đã có (ARCHITECTURE:900–912) |
| QA-P0-26 | Minor | Đóng | Không còn `session.kicked` ở bất kỳ tài liệu nào (danh sách log ARCHITECTURE:1200) |
| QA-P0-27 | Minor | Đóng | ARCHITECTURE:884 có `PEXPIRE` |
| QA-P0-28 | Minor | Đóng | PROTOCOL:316: trần 1 vi phạm/1000 ms **riêng cho từng mã** |
| QA-P0-29 | Minor | Đóng | PROTOCOL:287: `PAYLOAD_TOO_LARGE` "Không (transport đóng; vòng lặp chặn bằng D-28)" |
| QA-P0-30 | Minor | Đóng | NT1-19 (ROADMAP:282) đo từ `mapEnterAt` (client nhận `map:enter`) |
| QA-P0-31 | Minor | Đóng | NT1-28 (ROADMAP:291) đo bằng `x` trong snapshot, có lượt đối chứng ≥ 2090 px |
| QA-P0-32 | Minor | Đóng | DATABASE:2354 NFC + trim một chỗ; DATABASE:2390 một cách đếm (code point); PROTOCOL:1432 zod chỉ kiểm kiểu |
| QA-P0-33 | Minor | Đóng | DATABASE:2347 bộ chữ giới hạn Latin + tiếng Việt NFC + `0–9` + `_`, kiểm lại sau lowercase |
| QA-P0-34 | Minor | Đóng | DATABASE:2162 cửa sổ cố định, TTL đặt ở lần sai đầu |
| QA-P0-35 | Minor | Đóng | DATABASE:2312 `fnv1a32(characterId) % SAVE_SLOTS`, `SAVE_SLOTS = AUTOSAVE_INTERVAL_MS / TICK_MS`; ARCHITECTURE:699, AR-25 |
| QA-P0-36 | Minor | Đóng | DATABASE:2305–2306 và giả mã DATABASE:2328 ghi `*Points`; `last_login_at` chỉ ghi khi nạp |
| QA-P0-37 | Minor | Đóng | "NULL khi xoá mềm" chỉ còn ở `nameNormalized` (DATABASE:630) |
| QA-P0-38 | Minor | Đóng | DATABASE:1433, PROTOCOL:1365: username luôn chữ thường |
| QA-P0-39 | Minor | Đóng | D-20 (DECISIONS:56) đổi thành `bot001`…`botNNN` (1–999), khớp DATABASE:2244 và ARCHITECTURE:1130 |
| QA-P0-40 | Minor | Đóng | DATABASE dòng đầu trích D-34, D-37; DATABASE:2085 `CHECK (level BETWEEN 1 AND 100)` |
| QA-P0-41 | Minor | Đóng | DATABASE:2395: kick, lưu, gỡ rồi mới xoá mềm |
| QA-P0-42 | Minor | Đóng | PROTOCOL:1341: `Max-Age` = thời gian còn lại của phiên |
| QA-P0-43 | Minor | Đóng | PROTOCOL:1405: yêu cầu mới vô hiệu token chưa dùng trước đó |
| QA-P0-44 | Minor | Đóng | DATABASE:2198: bảo trì chặn cả đăng ký và refresh |
| QA-P0-45 | Minor | Đóng | DATABASE:2176 có `admin:kick` |
| QA-P0-46 | Minor | Đóng | DATABASE:59 ghi rõ sơ đồ rút gọn; DATABASE:87 thêm `current_gen` |
| QA-P0-47 | Minor | Đóng | MASTER_SPEC:696 tách REST/handshake (Redis) và event socket (RAM) |
| QA-P0-48 | Minor | Đóng | MASTER_SPEC:647 chỉ hiện khi `document.fullscreenEnabled` |
| QA-P0-49 | Minor | Đóng (có theo dõi) | ASSUMPTIONS:40 (A-14) không còn tự nhận "đã xác nhận" và ghi rõ chưa có `D-xx`. Phạm vi âm thanh sẽ thành D-45 ở commit sau; khi đó A-14 cần trỏ D-45 |
| QA-P0-50 | Minor | Đóng | MASTER_SPEC:278 nêu kiểu thuộc tính Tiled; ASSETS:242 `parallaxFar`/`parallaxNear` là texture key kiểu `string` |
| QA-P0-51 | Minor | Đóng | MASTER_SPEC:693 `pnpm db:backup` từ GĐ3 |
| QA-P0-52 | Minor | Đóng | MASTER_SPEC:34 cập nhật câu về `CLAUDE.md` |
| QA-P0-53 | Minor | Đóng | README:8 thống nhất trạng thái (GĐ0 đã sửa theo QA, bắt đầu GĐ1) |
| QA-P0-54 | Minor | Đóng | CLAUDE.md:65 có `--duration 300 --spread 600` |

### 10.4 Lỗi mới do bản sửa (QA-P0-55..64)

| Mã | Mức | Vị trí (tại `53ab0cb`) | Tóm tắt |
|---|---|---|---|
| QA-P0-55 | Major | PROTOCOL:74–80, ARCHITECTURE:969–972 và ARCHITECTURE:977, PROTOCOL:157 | Code mẫu `auth` gửi token rỗng khi refresh lỗi bất kỳ, trái với đoạn mô tả mới: 503/403 phải dừng kết nối, chỉ 401 `REFRESH_INVALID` mới là mất phiên |
| QA-P0-56 | Major | ROADMAP:292 (NT1-29), :312 (NT1-49), :658 (P1-26); PROTOCOL:124, :128 | Handshake `ACCOUNT_BANNED`, `SERVER_FULL`, `INTERNAL` không có NT nào, dù NT1-29 chuyển "các mã khác" sang NT1-49 và P1-26 ghi "NT1-49 đạt cho từng mã" |
| QA-P0-57 | Minor | PROTOCOL:324, :287; ARCHITECTURE:1038 | `PAYLOAD_TOO_LARGE` không còn là vi phạm nhưng chưa nói còn ghi log có cấu trúc `protocol_violation` (D-08) hay dạng nào |
| QA-P0-58 | Minor | PROTOCOL:1432 và PROTOCOL:311 | `name: z.string()` không có `.max()`, trái quy tắc "chuỗi luôn có `.max()`" (hoặc cần ghi quy tắc chỉ áp cho payload socket) |
| QA-P0-59 | Minor | DECISIONS:56 (D-20) và DECISIONS:12 | Nội dung D-20 được sửa tại chỗ (từ `bot0NN` thành `botNNN`, 1–999), trái quy tắc "muốn đổi thì thêm quyết định mới ghi rõ thay thế D-xx" |
| QA-P0-60 | Minor | CLAUDE.md:92 và LEGAL:57, DATABASE:2393 | CLAUDE.md cấm chép danh sách từ cấm vào code; D-42/LEGAL mục 5 yêu cầu bản base64 trong `reserved-names.ts`. Cần ghi ngoại lệ ở CLAUDE.md |
| QA-P0-61 | Minor | LEGAL:7 | Dòng "Căn cứ" chưa thêm D-41, D-42, trong khi LEGAL 1.2 dựa trên hai quyết định đó (LEGAL:5) |
| QA-P0-62 | Minor | LEGAL:45 (và ASSETS:260, MASTER_SPEC Phần 4.2) và DECISIONS:96 | Quy tắc "không phối võ phục cam với chi tiết xanh lam" ở LEGAL không giới hạn giai đoạn, D-41 ghi "cho mọi tộc ở GĐ1". Cần thống nhất (nên bỏ "ở GĐ1" trong D-41) |
| QA-P0-63 | Minor | ASSUMPTIONS:27 (A-01) và ASSUMPTIONS:15 | Dòng A-01 giữ mã nhưng nội dung gốc (giả định, lý do, ảnh hưởng) bị ghi đè, trái quy tắc "giả định bị bác thì giữ dòng"; A-25, A-123 giữ nội dung cũ kèm chú thích |
| QA-P0-64 | Minor | MASTER_SPEC:301; ASSUMPTIONS:33 (A-07) và DECISIONS:94 (D-39) | Hai dòng mô tả portal vừa được sửa cho D-38 nhưng chưa nêu ngoại lệ D-39 (entity `LINKDEAD` chạm portal thì bỏ qua); ARCHITECTURE mục 8.2 đã có |

#### QA-P0-55 – Code mẫu `auth` đăng xuất người chơi khi refresh lỗi bất kỳ (Major)
- **Test case / tiêu chí:** TC-P1-NET-05, TC-P1-AUTH-17, TC-P1-UI-02; NT1-12, NT1-29
- **Môi trường:** commit `53ab0cb`, đọc tài liệu
- **Bước tái hiện:**
  1. Đọc code mẫu PROTOCOL:74–80 và ARCHITECTURE:969–972: `buildHandshakeAuth(...).then(cb, () => cb({ token: '', ... }))`, chú thích "refresh thất bại: token rỗng → server trả `AUTH_INVALID`".
  2. Đọc đoạn mô tả mới ARCHITECTURE:977 ("Refresh bị từ chối 503 `MAINTENANCE` hoặc 403 `ACCOUNT_BANNED` thì `GameSocket` dừng kết nối") và PROTOCOL:157 ("Chỉ 401 `REFRESH_INVALID` mới bị coi là mất phiên"); bảng ARCHITECTURE:1002 (`AUTH_INVALID` → refresh 1 lần, thất bại thì về Login).
- **Kết quả mong đợi:**
  - Hàm `auth` chỉ gửi token rỗng (dẫn tới màn Login) khi refresh trả 401 `REFRESH_INVALID`.
  - 503 `MAINTENANCE` dẫn tới màn bảo trì; 403 `ACCOUNT_BANNED` dẫn tới màn Login kèm thông báo.
  - 503 `SERVICE_UNAVAILABLE` hoặc 429: thử lại có backoff, không đăng xuất (PROTOCOL:1322).
- **Kết quả thực tế:** Code mẫu gửi token rỗng ở mọi lỗi. Làm theo nguyên mẫu thì khi server bảo trì hoặc Redis/Postgres lỗi trong lúc client tự kết nối lại, chuỗi sẽ là token rỗng → `AUTH_INVALID` → refresh thêm 1 lần → màn Login. Người chơi bị đăng xuất, không thấy màn bảo trì.
- **Gợi ý:** Sửa hai đoạn code mẫu để phân nhánh theo mã lỗi của refresh (ví dụ ném lỗi có `code` và gọi `socket.disconnect()` cùng màn tương ứng thay vì `cb({ token: '' })`).
- **Trạng thái:** Mở

#### QA-P0-56 – Handshake `ACCOUNT_BANNED`, `SERVER_FULL`, `INTERNAL` chưa có tiêu chí (Major)
- **Test case / tiêu chí:** TC-P1-MP-01, TC-P1-WLD-15, TC-P1-NET-06; NT1-29, NT1-49
- **Bước tái hiện:**
  1. Đọc NT1-29 (ROADMAP:292): "các mã từ chối handshake khác: NT1-49".
  2. Đọc NT1-49 (ROADMAP:312): chỉ có `AUTH_INVALID`, `AUTH_EXPIRED`, `PROTOCOL_MISMATCH`, `CHARACTER_NOT_FOUND`.
  3. Đọc P1-26 (ROADMAP:658): handshake gồm `ACCOUNT_BANNED`, `SERVER_FULL`, và "NT1-49 đạt (integration cho từng mã `connect_error`...)".
  4. Đọc PROTOCOL:124 (bước 5 `ACCOUNT_BANNED`), :128 (bước 9 `SERVER_FULL`), :131 (lỗi hạ tầng → `INTERNAL`).
- **Kết quả mong đợi:** Mỗi mã `connect_error` của PROTOCOL mục 2.2 có tiêu chí GĐ1. `MAINTENANCE` đã có ở NT1-12, `RATE_LIMITED` ở NT1-29.
- **Kết quả thực tế:** Ba mã `ACCOUNT_BANNED`, `SERVER_FULL`, `INTERNAL` (fail-closed khi Redis/Postgres lỗi, A-51) không thuộc NT nào của GĐ1. NT1-39 chỉ kiểm `/health`; NT1-19 chỉ kiểm portal vào map đầy, không kiểm handshake.
- **Gợi ý:** Thêm 3 nhánh vào NT1-49: `BANNED` → `ACCOUNT_BANNED` (chỉ sau JWT hợp lệ); map đã lưu đủ `MAX_INSTANCES_PER_MAP` khu đầy → `SERVER_FULL`; Redis dừng → `INTERNAL`.
- **Trạng thái:** Mở

### 10.5 Việc cần làm khi đưa D-44, D-45 vào tài liệu (không tính là lỗi)
Hai quyết định đã chốt sau `53ab0cb`. Các chỗ dưới đây ở `53ab0cb` sẽ trái với chúng nếu không sửa cùng lúc.

**D-44 (khoá tạm không chặn refresh, chỉ `BANNED` chặn):**
- DECISIONS:98 (D-43): "Kiểm `MAINTENANCE_MODE`, tài khoản `BANNED` và khoá tài khoản **trước** khi xoay token". Cần ghi rõ "khoá tài khoản" ở đây là `BANNED`.
- Đóng các chỗ đang ghi "chờ Q-17": PROTOCOL:1397, DATABASE:1508, ASSUMPTIONS:204 (A-128 ý 4), ASSUMPTIONS:262 (Q-17).
- ARCHITECTURE:429: câu "Tài khoản đang khoá trả 429 `TOO_MANY_ATTEMPTS`" nằm trong đoạn refresh, dễ hiểu thành refresh trả 429. Nên ghi rõ là chỉ đăng nhập.
- Lưu ý câu chữ: "chỉ `BANNED` chặn refresh" nên hiểu là "trong các trạng thái tài khoản". Bảo trì vẫn trả 503 cho refresh theo PROTOCOL 10.2, DATABASE:2198, NT1-10, NT1-12, A-77.

**D-45 (âm thanh GĐ1: nhạc nền mỗi map, tiếng nhảy, tiếng bấm nút, hai thanh âm lượng nhạc/hiệu ứng lưu `localStorage`, mọi âm thanh chỉ phát sau thao tác đầu tiên):**
- Các chỗ đang mô tả **một** thanh âm lượng chung:
  - ARCHITECTURE:336 (`'ui:settings': { volume: number; … }`), ARCHITECTURE:274;
  - ROADMAP:202, :215, :297 (NT1-34), :678 (P1-46);
  - MASTER_SPEC:607, :614; ASSETS:105; ASSUMPTIONS:40 (A-14, cần trỏ D-45).
- ROADMAP:202 và MASTER_SPEC:614 chỉ nói "nhạc" bắt đầu sau thao tác đầu tiên. D-45 áp cho mọi âm thanh.

### 10.6 Cập nhật kế hoạch kiểm thử
[TEST_PLAN.md](TEST_PLAN.md) lên bản 0.3 (203 case):
- **Theo quyết định mới:**
  - D-40: CHAR-01, 02, 05, UI-01.
  - D-41: IP-07.
  - D-42: CHAR-03, 15, CHAR-17 mới.
  - D-43: AUTH-10 (mọi thế hệ, MAC sai không thu hồi, request song song), AUTH-17 (bảo trì/cấm không xoay token).
  - D-44: AUTH-07, bước 7.
  - D-45: WLD-18, HUD-08.
  - D-39: NET-10 mới.
- **Theo NT mới:** NT1-49 (MP-01, bổ sung cả `ACCOUNT_BANNED`, `SERVER_FULL`, `INTERNAL` theo QA-P0-56), NT1-50 (AUTH-11, AC-15), NT1-51 (MP-13 với 3 cách thoát).
- **Khác:**
  - AC-05 ghi thời điểm bị kick khoảng giây 5–6 (trần vi phạm riêng từng mã, PROTOCOL:316).
  - Bỏ mọi ghi chú "chờ QA-P0-xx"; ma trận NT1-01..51.

### 10.7 Rủi ro còn lại
- Phần đầu DATABASE ghi `prisma validate` đã pass, nhưng schema đổi trong commit này. QA không chạy lại vì cần tải Prisma; sẽ kiểm khi có code ở GĐ1 (SET-03, BLD-01).
- Phần GĐ2–GĐ9 của DATABASE và ROADMAP chỉ được rà ở những chỗ diff chạm tới.

### 10.8 Dọn dẹp
- Đã xoá bản clone và thư mục kết quả tạm trong scratchpad. Không bật tiến trình, container hay cổng nào. Không chạy lệnh git đổi trạng thái trong `D:\nro`.
- File QA sửa trong lượt này (chưa commit, theo thoả thuận Prompt sẽ commit): `docs/qa/PHASE-0-REPORT.md` (thêm mục 10), `docs/qa/TEST_PLAN.md` (0.3).

# DRAGON WORLD – KẾ HOẠCH KIỂM THỬ (TEST PLAN)

| Mục | Giá trị |
|---|---|
| Tài liệu | `docs/qa/TEST_PLAN.md` (QA sở hữu, D-21) |
| Phiên bản | 0.6 |
| Ngày | 2026-12-24 |
| Người soạn | Session QA (kiểm thử độc lập) |
| Người duyệt | Session Prompt (trưởng dự án) |
| Căn cứ | Bộ tài liệu GĐ0 tại commit `53ab0cb`: [ROADMAP.md](../ROADMAP.md) (NT1-01..NT1-51), [PROTOCOL.md](../PROTOCOL.md), [DECISIONS.md](../DECISIONS.md) (D-01..D-43; D-44 và D-45 đã được trưởng dự án chốt, sẽ vào DECISIONS ở commit sau), [ARCHITECTURE.md](../ARCHITECTURE.md), [DATABASE.md](../DATABASE.md), [MASTER_SPEC.md](../MASTER_SPEC.md), [ASSUMPTIONS.md](../ASSUMPTIONS.md), [ASSETS.md](../ASSETS.md), [LEGAL.md](../LEGAL.md) |
| Trạng thái | Đã căn theo tài liệu tại `53ab0cb` và D-39..D-45. Kết quả kiểm tài liệu (kể cả retest): [PHASE-0-REPORT.md](PHASE-0-REPORT.md). |

**Lịch sử thay đổi**

| Phiên bản | Thay đổi |
|---|---|
| 0.1 | Bản đầu, soạn trước khi có tài liệu GĐ0 |
| 0.2 | Căn theo tài liệu tại `9e20adb`: tên event, mã lỗi, hằng số, mã NT1-xx thật. Viết lại AC-05/06 theo D-35. Thêm case cho D-35 (đứng chờ tối đa 10 tick rồi bước trung tính), D-36 (`readyReceived`), D-38 (portal) và D-30 (kick khi thu hồi phiên). Thêm cột NT và ma trận NT1 → TC. Đánh dấu G-xx đã xử lý bằng D-xx nào. Giữ nguyên mọi ID cũ, vì tài liệu của đội dev đang trỏ tới chúng; case mới được đánh số tiếp theo. |
| 0.3 | Căn theo `53ab0cb` và quyết định D-39..D-45: giới tính `MALE`/`FEMALE` (D-40), bảng màu Nhân Tộc không có cam (D-41), tên cấm 2 lớp (D-42), phát hiện dùng lại refresh token ở mọi thế hệ và kiểm bảo trì/cấm trước khi xoay (D-43), khoá tạm không chặn refresh (D-44), âm thanh GĐ1 (D-45), entity `LINKDEAD` rơi khỏi map (D-39). Gắn NT1-49 (handshake), NT1-50 (đăng xuất), NT1-51 (vị trí sau khi thoát). Thêm CHAR-17, NET-10. Bỏ mọi ghi chú "chờ QA-P0-xx". |
| 0.4 | Căn theo mốc M3 (`e864e6b`): WLD-05 và WLD-17 dùng hố của `windy_meadow` (cột tile 114–116; `dawn_village` không có hố, A-214); HUD-07 đếm điểm theo `hud-minimap-self`/`-player`/`-portal` và toạ độ `data-world-x`/`data-world-y` (A-235); HUD-08 dùng `character-info-window`, `world-map-window` (A-235, A-266), Cài đặt (O) là P1-46 mốc M4 (A-215); MOB-02 theo bán kính 56 CSS px, vùng chết 15 %, ngưỡng đi bộ 50 % (MASTER_SPEC Phần 18, A-227); MOB-08 dùng `btn-fullscreen`, chỉ ở chế độ cảm ứng (A-226). Giữ nguyên mọi ID. |
| 0.5 | Căn theo D-49..D-52 (trả lời Q-18..Q-21): CHAT-05 bỏ phần bong bóng chat, nằm ngoài GĐ1 (D-51); MP-03 và WLD-11 đo theo cách của D-49 (A-303, A-304); MP-14 và NET-01 kiểm mã thoát 0 và `shutdown.complete` (D-52); thêm MP-22 (nút "Về chọn nhân vật", D-50) và NET-11 (tắt êm khi PostgreSQL chết → mã thoát 1, D-52); thêm mục 5.6.1: các số QA đo và báo cáo kèm NT1-23, NT1-25 (không phải ngưỡng). Giữ nguyên mọi ID. |
| 0.6 | Căn theo D-55 (lịch tự nối lại mới, A-386): NET-01 thay "backoff 1 s → 10 s (±50%)" bằng lịch mốc 1; 3; 5,5; 8 s rồi 12–15 s; NET-08 ghi lịch mới, cận ≤ 8 lần trong mọi cửa sổ 60 s và mốc màn lỗi `INTERNAL` khoảng 8–8,5 s. Giữ nguyên mọi ID. |

---

## Mục lục

1. [Mục tiêu và phạm vi](#1-mục-tiêu-và-phạm-vi)
2. [Chiến lược kiểm thử chung](#2-chiến-lược-kiểm-thử-chung)
3. [Môi trường, công cụ, dữ liệu test](#3-môi-trường-công-cụ-dữ-liệu-test)
4. [Tiêu chí Đạt/Không đạt và phân loại bug](#4-tiêu-chí-đạtkhông-đạt-và-phân-loại-bug)
5. [Bộ test case Giai đoạn 1](#5-bộ-test-case-giai-đoạn-1)
6. [Ma trận NT1 → test case](#6-ma-trận-nt1--test-case)
7. [Script tự động trong `qa/`](#7-script-tự-động-trong-qa)
8. [Góp ý cho tài liệu](#8-góp-ý-cho-tài-liệu)
9. [Phụ lục: mẫu bug và mẫu báo cáo phase](#9-phụ-lục-mẫu-bug-và-mẫu-báo-cáo-phase)

---

## 1. Mục tiêu và phạm vi

### 1.1 Mục tiêu
- Xác nhận độc lập (không dựa vào lời đội dev) rằng mỗi giai đoạn đạt đúng tiêu chí nghiệm thu trong [ROADMAP.md](../ROADMAP.md).
- Bảo vệ hai thứ khó sửa về sau: **tính authoritative của server** (client không gian lận được vị trí, HP, KI, EXP, vàng, sát thương) và **tính nguyên bản về bản quyền** ([LEGAL.md](../LEGAL.md)).
- Giữ chất lượng không đi lùi: mỗi phase sau chạy lại bộ hồi quy `[R]` của các phase trước (NTC-03).

### 1.2 Phạm vi QA
| Trong phạm vi | Ngoài phạm vi |
|---|---|
| Kiểm thử hộp đen qua UI, REST, Socket.IO | Sửa code ứng dụng, sửa bug (đội dev làm) |
| Đọc code và cấu hình để lấy hằng số mong đợi, rà soát bảo mật tĩnh | Tự thêm dependency mà Prompt chưa duyệt (kể cả trong `qa/package.json`, vì nó đổi `pnpm-lock.yaml`, R1-08) |
| Script kiểm thử trong `qa/`, báo cáo trong `docs/qa/` (D-21) | Commit, push, mọi lệnh git làm đổi trạng thái |
| Đo hiệu năng cơ bản trên máy local | Tải lớn, thiết bị thật (GĐ9, R1-05) |

### 1.3 Nguyên tắc
1. **Không tin client.** Mọi test chống gian lận đều đi thẳng vào REST/socket bằng script, bỏ qua UI.
2. **Test trên commit.** Mỗi lượt test ghi `git rev-parse HEAD` và `git status`. Có thay đổi chưa commit thì ghi vào báo cáo và ưu tiên test bản clone sạch.
3. **Bằng chứng cho mọi kết luận:** log, output script, ảnh chụp, frame mạng, số đo `__DW_DEBUG__` hoặc `GET /api/dev/metrics`.
4. **Không phá việc của đội dev.** Test phá hủy (restart server, flood, lockout, tải) chạy trên stack riêng của QA hoặc khi đội dev rảnh (mục 3.3).

---

## 2. Chiến lược kiểm thử chung

### 2.1 Các tầng test

| Tầng | Ai viết | Nội dung | Công cụ | Khi chạy |
|---|---|---|---|---|
| T1. Unit | Đội dev | `stepPlayer`, golden run, va chạm, parser/validator Tiled, schema zod, luật tên, input processor (D-35), AOI, scheduler, snapshot builder, prediction, interpolation, clock sync, api-client | Vitest (`pnpm test:unit`, không cần Docker) | Mỗi commit |
| T2. Integration server | Đội dev | `apps/server/test/*.int-spec.ts`: config, health, auth, lockout, reset, characters, dev-tools, handshake, multiplayer, portal, chat, anti-abuse, reconnect, persistence | Vitest + Docker, DB `dragonworld_test`, Redis `/1` | `pnpm test:e2e` |
| T3. E2E của dự án | Đội dev | `e2e/full-flow`, `two-players`, `mobile-landscape`, `no-fake-elements`, `reconnect`, `physics-parity` | Playwright `webServer` | `pnpm test:e2e` |
| T4. Hộp đen API/Socket | QA | Validate, phân quyền, chống gian lận, rate limit, giao thức sai | Script Node 22 trong `qa/` | Mỗi phase được giao |
| T5. E2E hộp đen | QA | 2+ người chơi, chuyển map, reconnect, mobile cảm ứng, bàn phím | Playwright của QA (`qa/e2e`) | Mỗi phase |
| T6. Thủ công / thăm dò | QA | Cảm nhận độ mượt, UI, camera, parallax, âm thanh, mobile | Built-in browser (Chromium) | Mỗi phase |
| T7. Bảo mật tĩnh | QA | Quét secret, query SQL thô, CORS/cookie, header, `pnpm audit`, quét bundle | `qa/static/*` | Mỗi phase |
| T8. Hiệu năng cơ bản | QA + đội dev | `pnpm bots` (NT1-38), 30 bot mobile (NT1-37), bot riêng của QA để đối chiếu | `tools/load-bot`, `qa/load/bots.mjs`, CDP | Mỗi phase đổi netcode |
| T9. Bản quyền | QA | Quét theo [LEGAL.md](../LEGAL.md) mục 2–3, duyệt thiết kế theo mục 4 | `qa/static/copyright-scan.mjs` + duyệt tay | Mỗi phase |
| T10. Tài liệu | QA | Liên kết, mục/Phần, mã D/A/AR/Q/P1/NT1/NTC/R1/AS/G/TC có thật; con số khớp giữa các file | `qa/static/doc-refs.mjs` + đọc chéo | Mỗi phase |
| T11. Hồi quy | QA | Bộ case `[R]` của các phase trước | Tất cả ở trên | Từ GĐ2 |

### 2.2 Ưu tiên test case
- **P0**: gắn trực tiếp với một tiêu chí NT, luồng chính hoặc bảo mật cốt lõi. Phải chạy hết mới được kết luận phase.
- **P1**: tính năng trong phạm vi nhưng không có NT riêng. Chạy hết trong điều kiện bình thường.
- **P2**: biên, trải nghiệm. Chưa chạy thì ghi rõ trong báo cáo.

`[R]` = thuộc bộ hồi quy, chạy lại ở mọi phase sau. Cột **NT** ghi tiêu chí ROADMAP mà case chứng minh.

### 2.3 Quy trình mỗi phase (khi Prompt giao)
1. **Vào test:** Prompt giao phase; đội dev báo xong kèm commit hash và `docs/reports/PHASE-<n>-DEV-REPORT.md`; README có "Hướng dẫn chạy GĐn".
2. **a.** Cài từ đầu theo README ở chế độ C (clone sạch), đúng 4 lệnh `docker compose up -d` → `pnpm install` → `pnpm bootstrap` → `pnpm dev` (D-03, D-33).
3. **b.** `pnpm typecheck`, `pnpm lint` (gồm `pnpm lint:copyright`), `pnpm build`, `pnpm test` 3 lần liên tiếp, đọc coverage.
4. **c.** Thủ công qua built-in browser: 2 tài khoản (`localhost` và `127.0.0.1`, D-06), desktop và mobile ngang, bàn phím và cảm ứng.
5. **d.** Bảo mật, chống gian lận bằng script `qa/`.
6. **e.** Quét bản quyền và tài liệu.
7. **f.** Viết `docs/qa/PHASE-<n>-REPORT.md` theo mẫu 9.2. Dòng đầu tin nhắn cuối lượt là kết luận.
8. **Ra test:** mục 4.2. **Test lại:** chạy lại case lỗi và case liên quan khi đội dev báo đã sửa.

---

## 3. Môi trường, công cụ, dữ liệu test

### 3.1 Môi trường
| Thành phần | Giá trị |
|---|---|
| OS | Windows 11 Home Single Language 10.0.26300 |
| Node / pnpm | 22.13.0 / 9.15.9 (dự án ghim Node 22 LTS, pnpm 9.15) |
| Docker | 29.1.3 (Docker Desktop) |
| Git | `core.autocrlf=true`; repo có `.gitattributes` `* text=auto eol=lf` (D-24), cần kiểm thực tế ở SET-02 |
| Shell | PowerShell 5.1, cmd, Git Bash (A-61) |
| Dịch vụ dev | client `http://localhost:5173` (Vite proxy `/api`, `/socket.io` → `:3000`), server `:3000` (REST `/api`, `GET /health`, Socket.IO namespace `/game` path `/socket.io`), Postgres 16 DB `dragonworld` user `dw`, Redis 7 `/0`, Mailpit SMTP 1025 / UI 8025 |
| Stack e2e của dự án | cổng 3001/5180, DB `dragonworld_test`, Redis `/1` (R1-09, D-04) |
| Stack riêng của QA (chế độ I) | cổng 3100/5273, DB `dragonworld_qa`, Redis `/2`, cùng Mailpit |
| Trình duyệt thủ công | Built-in browser (Chromium) |
| Trình duyệt tự động | Playwright Chromium (bắt buộc); Firefox, WebKit theo NT1-05 (`test:e2e` tự cài) |
| Viewport | Desktop 1280×720, 1366×768, 1920×1080; mobile ngang 740×360 (built-in browser giả lập cảm ứng khi rộng dưới 768px) và Playwright `Pixel 7 landscape`, `iPhone 13 landscape`; mobile dọc 375×812 |

### 3.2 Công cụ
| Nhu cầu | Cách làm |
|---|---|
| REST, cookie | `fetch` của Node 22 và cookie jar tự viết (`qa/lib/http.mjs`) |
| Socket.IO | `qa/lib/sio-raw.mjs`: client Engine.IO v4 / Socket.IO v5 tối giản trên `WebSocket` của Node 22, gửi được frame sai định dạng (JSON parser mặc định, [PROTOCOL.md](../PROTOCOL.md) mục 1.2). Tình huống hợp lệ dùng `socket.io-client` nếu Prompt duyệt (mục 7.2) |
| Trạng thái client | `window.__DW_DEBUG__` (D-18, cộng `transition`, `textureCount`, `renderTick`... ở [ARCHITECTURE.md](../ARCHITECTURE.md) mục 16.3) |
| Trạng thái server | `GET /api/dev/metrics` và log `metrics` mỗi 10 s (D-19), `GET /health` |
| Đổi chỉ số để kiểm HUD | `POST /api/dev/characters/:id/stats` (D-16; `NODE_ENV=development` và `DEV_TOOLS=true`) |
| Đọc DB | Chỉ đọc qua `docker exec <postgres> psql -U dw -d <db> -c "select ..."`. Chỉ ghi vào `dragonworld_qa` |
| Mail | Mailpit REST API `/api/v1/messages`, `/api/v1/search` |
| Mạng xấu | `qa/tools/net-chaos.mjs` (proxy TCP: trễ, jitter, cắt); Playwright `context.setOffline()`, CDP `Network.emulateNetworkConditions` |
| CPU yếu, đa chạm | CDP `Emulation.setCPUThrottlingRate`, `Input.dispatchTouchEvent` nhiều điểm |
| Nguồn IP khác nhau (khoá theo tài khoản, NT1-08) | Gọi API qua `127.0.0.1`, `[::1]` và IP LAN của máy: ba địa chỉ nguồn khác nhau mà không cần header giả |
| CPU/RAM server | `qa/tools/proc-sampler.ps1` (lấy mẫu `Get-Process`) |

### 3.3 Chế độ chạy và quy tắc phối hợp
| Chế độ | Mô tả | Được làm | Điều kiện |
|---|---|---|---|
| **S – dùng chung** | Dùng stack `pnpm dev` của đội dev | Đọc, đăng ký tài khoản `qa_*`, chơi thử, test không phá. Lưu ý giới hạn đăng ký 5/giờ/IP (`RL_REGISTER_PER_HOUR_PER_IP`) | Bất kỳ lúc nào |
| **I – stack riêng** | QA chạy server/client của commit đang test với env riêng (D-17): `PORT=3100`, `CLIENT_PORT=5273`, `DATABASE_URL=.../dragonworld_qa`, `REDIS_URL=redis://localhost:6379/2`, `CORS_ORIGINS=http://localhost:5273,http://127.0.0.1:5273`, `PUBLIC_APP_URL=http://localhost:5273`, `DEV_TOOLS=true`, và ngưỡng/TTL ngắn tùy case | Restart/kill server, flood, lockout, tải, đổi chỉ số nhân vật QA | Tạo DB `dragonworld_qa` trong container Postgres (không đụng `dragonworld`) chỉ khi đội dev rảnh; ghi trong báo cáo |
| **C – clone sạch** | `git clone D:\nro D:\dw-qa\clean-<runid>` (chỉ đọc repo gốc), chạy đúng 4 lệnh README trên cổng mặc định | Nghiệm thu NT1-01..05, NT1-45, NT1-47 | Chỉ khi đội dev rảnh (`ListAgents`). Có thể phải `docker compose stop` container của đội dev (không xoá volume) rồi bật lại. Ghi rõ trong báo cáo |

Quy tắc: kiểm `ListAgents` trước khi chiếm cổng hay đụng Docker; không bao giờ `docker compose down -v` hay xoá dữ liệu của đội dev khi Prompt chưa đồng ý; tắt mọi tiến trình QA tự bật (ghi PID, kiểm cổng trống lúc kết thúc); clone sạch ở đường dẫn ngắn `D:\dw-qa\...` để tránh vượt MAX_PATH.

### 3.4 Dữ liệu test
| Loại | Quy ước |
|---|---|
| Run ID | `R<yyyymmdd-hhmm>`, ghi trong báo cáo và tên dữ liệu |
| Username | `qa_<6 ký tự base36 của run>_<nn>`, khớp `^[a-z0-9_]{4,20}$` |
| Email | `qa-<runid>-<nn>@dw.test` (tên miền `.test` dành riêng) |
| Mật khẩu | Sinh ngẫu nhiên 16 ký tự mỗi run (8–128 ký tự theo [PROTOCOL.md](../PROTOCOL.md) mục 10.5), lưu ở `qa/.local/accounts.json` (bỏ qua bằng `qa/.gitignore`). Không ghi mật khẩu vào báo cáo |
| Điều khoản | Đăng ký gửi `acceptTerms: true` và `termsVersion` lấy từ `GET /api/public/terms` |
| Tên nhân vật | `QA` + 4–6 ký tự base36 (ví dụ `QAx7k2`), khớp `^[\p{L}\p{N}_]{3,16}$` |
| Bot tải | Tài khoản `bot001`…`bot020` của `pnpm seed:bots` (D-20), mật khẩu từ `SEED_BOT_PASSWORD` của môi trường đang test |
| Payload tấn công | `qa/data/payloads.json`: XSS, SQLi, Unicode (NFD, zero-width, RTL override, zalgo, emoji, homoglyph, chữ số mũ, số La Mã), chuỗi dài |
| Từ cấm | `qa/data/banned-words.json`: danh sách A, B theo [LEGAL.md](../LEGAL.md) và danh sách cảnh báo C của QA, **mã hoá base64** để chính file đó không vi phạm |
| Dọn dẹp | Chế độ I: xoá DB `dragonworld_qa` và `FLUSHDB` Redis `/2` sau run. Chế độ S: xoá nhân vật `QA*` qua API; tài khoản để lại (GĐ1 không có API xoá tài khoản) và ghi trong báo cáo |

---

## 4. Tiêu chí Đạt/Không đạt và phân loại bug

### 4.1 Trạng thái một test case
| Trạng thái | Nghĩa |
|---|---|
| **Đạt** | Kết quả thực tế khớp kết quả mong đợi, có bằng chứng |
| **Không đạt** | Không khớp, có bug mã `QA-P<n>-<số>` |
| **Bị chặn** | Không chạy được do bug khác hoặc môi trường (ghi lý do, mã bug gây chặn) |
| **N/A** | Không áp dụng theo spec đã chốt (ghi căn cứ) |
| **Chưa chạy** | Chỉ chấp nhận cho P2 |

Case có yếu tố mạng hoặc ngẫu nhiên chạy **ít nhất 10 lần**, 10/10 mới Đạt (ROADMAP mục 3.1 đã áp dụng quy ước này cho NT1).

### 4.2 Kết luận một phase
- **ĐẠT**: mọi case P0 đã chạy; mọi NT của phase Đạt; 0 Blocker, 0 Major đang mở; quét bản quyền sạch.
- **ĐẠT CÓ NGOẠI LỆ**: như trên nhưng còn Major được Prompt chấp nhận bằng văn bản (ghi rõ, kèm hạn sửa).
- **KHÔNG ĐẠT**: còn Blocker, hoặc Major chưa được chấp nhận, hoặc có NT Không đạt/Bị chặn.
- Minor không chặn kết luận nhưng phải liệt kê.

### 4.3 Mức độ bug
| Mức | Với code (GĐ1 trở đi) | Với tài liệu (GĐ0) |
|---|---|---|
| **Blocker** | Hỏng một NT hoặc luồng chính; lỗ hổng bảo mật/gian lận; mất dữ liệu; vi phạm bản quyền; không cài được theo README; server sập hoặc treo vì gói của một client | Lỗi khiến đội dev làm sai hoặc QA không kiểm được GĐ1 |
| **Major** | Tính năng trong phạm vi sai hoặc thiếu nhưng không chặn luồng chính; reconnect thất bại 1–9/10 lần; test chập chờn; trình duyệt chiếm thao tác cảm ứng; phần tử giả (D-07); không đạt ngưỡng hiệu năng | Mâu thuẫn giữa các tài liệu hoặc con số lệch; thiếu tiêu chí cho một mục trong phạm vi |
| **Minor** | Thẩm mỹ, chữ, bố cục nhỏ, thông báo lỗi chưa thân thiện | Lỗi trình bày, câu chữ cũ, thiếu chú thích |

Mức độ do QA đánh giá; Prompt có quyền điều chỉnh và việc điều chỉnh được ghi lại trong báo cáo.

---

## 5. Bộ test case Giai đoạn 1

Quy ước: **Loại** A = tự động (script `qa/` hoặc Playwright), M = thủ công, A/M = cả hai. "Chế độ I" nghĩa là case cần env riêng (mục 3.3). Hằng số lấy từ [PROTOCOL.md](../PROTOCOL.md) mục 4 và [DECISIONS.md](../DECISIONS.md) D-17.

### 5.1 SET – Cài đặt và chạy theo README (Windows)

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-SET-01 | README nêu đủ điều kiện | 1) Đọc README trên clone sạch<br>2) So với `.nvmrc`, `packageManager`, `engines` | Có mục "Hướng dẫn chạy GĐ1", tiêu đề "Dragon World"; ghi Node 22, pnpm 9.15, Docker Desktop, các cổng; khớp cấu hình | M | P0 [R] | NT1-01, NT1-47 |
| TC-P1-SET-02 | `docker compose up -d` trên clone mới (`autocrlf=true`) | 1) Clone sạch<br>2) `docker compose up -d`<br>3) `docker compose ps`, log Postgres<br>4) `git ls-files --eol` cho file init và `*.sh` | `postgres:16-alpine`, `redis:7-alpine`, `axllent/mailpit` chạy; init script tạo `dragonworld_test`; file init là LF trong working tree; không lỗi CRLF | A/M | P0 [R] | NT1-45 |
| TC-P1-SET-03 | `pnpm install` | 1) `pnpm install`<br>2) `pnpm install --frozen-lockfile` | Thành công, không cần build tools C++ (`@node-rs/argon2` và Prisma engine có bản dựng sẵn); lockfile khớp | A | P0 [R] | NT1-01 |
| TC-P1-SET-04 | `pnpm bootstrap` rồi `pnpm dev` | 1) Xác nhận chưa có `apps/server/.env`<br>2) `pnpm bootstrap`<br>3) `pnpm dev`<br>4) Mở `http://localhost:5173` | Bootstrap chạy đúng script của dự án (không phải lệnh có sẵn của pnpm, R1-01), tạo `.env` từ `.env.example`, migrate, seed; màn đăng nhập hiện ra | A/M | P0 [R] | NT1-01 |
| TC-P1-SET-05 | Đúng 4 lệnh, không bước tay | Đếm mọi thao tác ngoài 4 lệnh; đo thời gian | 0 bước thủ công (không copy `.env`, không migrate/seed tay) | M | P0 [R] | NT1-01 |
| TC-P1-SET-06 | Script chạy trên nhiều shell | Chạy `pnpm bootstrap`, `pnpm dev`, `pnpm test:unit` trong PowerShell 5.1, cmd, Git Bash | Chạy được; `package.json` không có `rm -rf`, `cp`, `VAR=x cmd` (A-61) | A | P1 | — |
| TC-P1-SET-07 | Đường dẫn có dấu cách | Clone vào `D:\dw-qa\clean dir\` rồi chạy 4 lệnh | Chạy được, hoặc README ghi rõ hạn chế | M | P2 | — |
| TC-P1-SET-08 | Dừng `pnpm dev` sạch | Ctrl+C rồi kiểm tiến trình node và cổng 3000/5173 | Không còn tiến trình giữ cổng; chạy lại ngay được | A | P1 [R] | — |
| TC-P1-SET-09 | Chạy lại lần 2 | 1) Đếm dòng `announcements`, `server_settings`, tài khoản `ADMIN`; ghi hash `.env`<br>2) `docker compose up -d`, `pnpm bootstrap`, `pnpm dev`<br>3) Đếm lại | Không lỗi; `.env` không bị ghi đè; số dòng không đổi (seed idempotent) | A | P0 [R] | NT1-03 |
| TC-P1-SET-10 | Xung đột cổng | Chiếm cổng 5432 hoặc 3000 trước khi chạy | Lỗi rõ ràng; README có hướng dẫn xử lý sự cố | M | P2 | — |
| TC-P1-SET-11 | README "chơi thử" đúng từng bước | Làm theo: đăng ký, tạo nhân vật, điều khiển PC/mobile, thử 2 trình duyệt (D-06), chạy test, chạy bot, xem mail ở Mailpit | Mọi bước đúng thực tế, không thiếu | M | P0 [R] | NT1-47 |
| TC-P1-SET-12 | `.env.example` đầy đủ | `qa/static/env-audit.mjs`: so biến code đọc (`ConfigService`, schema zod `infra/config`) với `apps/server/.env.example` và bảng [ARCHITECTURE.md](../ARCHITECTURE.md) mục 15.1 | Đủ mọi biến D-17 và biến bổ sung ([PROTOCOL.md](../PROTOCOL.md) mục 4, `COOKIE_SECURE`); giá trị dev an toàn; không secret thật | A | P0 [R] | NT1-42 |
| TC-P1-SET-13 | Dữ liệu còn sau khi tắt/bật Docker | Tạo tài khoản, `docker compose stop`, `up -d`, đăng nhập lại | Dữ liệu còn (volume có tên) | M | P2 | — |
| TC-P1-SET-14 | Thiếu `.env` và chế độ production | 1) Xoá `apps/server/.env`, khởi động server<br>2) `NODE_ENV=production` không có `JWT_ACCESS_SECRET` | (1) chạy bằng mặc định dev; (2) thoát mã ≠ 0, log tên biến thiếu | A | P0 [R] | NT1-02 |
| TC-P1-SET-15 | Workspace có `qa`, đội dev không đụng `qa/` | Đọc `pnpm-workspace.yaml`; `git log --stat -- qa docs/qa` | Gồm `apps/*`, `packages/*`, `qa`; không commit nào của đội dev sửa `qa/`, `docs/qa/` | A | P0 [R] | NT1-43 |

### 5.2 BLD – Typecheck, lint, build, test

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-BLD-01 | Typecheck | `pnpm typecheck` | 0 lỗi | A | P0 [R] | NT1-04 |
| TC-P1-BLD-02 | Lint | `pnpm lint` | 0 lỗi; có `lint:copyright`; rule `max-lines` 400 và `no-explicit-any` bật; ghi số warning | A | P0 [R] | NT1-04, NT1-44 |
| TC-P1-BLD-03 | Build | `pnpm build`; quét bundle client | Build được; bundle không có chuỗi `__DW_DEBUG__`; ghi kích thước JS gzip | A | P0 [R] | NT1-04, NT1-40 |
| TC-P1-BLD-04 | `pnpm test` ổn định | Chạy 3 lần liên tiếp trên clone sạch | 3/3 pass; ghi số test unit/integration/e2e; fail không đều là test chập chờn (Major) | A | P0 [R] | NT1-05 |
| TC-P1-BLD-05 | Có đủ e2e bắt buộc | Đọc và chạy `e2e/full-flow`, `two-players`, `mobile-landscape`, `no-fake-elements`, `reconnect`, `physics-parity` | Có đủ; `full-flow` kiểm **vị trí do server xác nhận** đổi rồi qua portal, không chỉ bấm phím | A/M | P0 [R] | NT1-05 |
| TC-P1-BLD-06 | Test vật lý và coverage | Đọc test `packages/shared/src/physics/*`, golden run 10.000 bước; đọc báo cáo coverage | `physics/**` ≥ 90%, `modules/auth/**` ≥ 80%, ngưỡng làm fail lệnh | A | P0 [R] | NT1-06, NT1-17 |
| TC-P1-BLD-07 | Test không đụng dữ liệu dev | Đếm dòng mọi bảng DB `dragonworld` trước và sau `pnpm test` | Bằng nhau; test chỉ dùng `dragonworld_test` và Redis `/1` | A | P0 [R] | NT1-05 |
| TC-P1-BLD-08 | Docker tắt | Tắt Docker, chạy `pnpm test:unit` rồi `pnpm test:e2e` | `test:unit` pass (không cần build tay `@dw/shared`); `test:e2e` báo lỗi rõ trong ≤ 30 s, không treo | A | P0 [R] | NT1-05 |

### 5.3 AUTH – Tài khoản, phiên, quên mật khẩu, thông báo

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-AUTH-01 | Đăng ký hợp lệ | `POST /api/auth/register`, đọc bảng `accounts` | Thành công; hash bắt đầu `$argon2id$v=19$m=19456,t=2,p=1`; lưu `termsVersion`, `termsAcceptedAt`; không có mật khẩu rõ trong DB hay log | A/M | P0 [R] | NT1-07 |
| TC-P1-AUTH-02 | Validate đăng ký | Gửi: username viết hoa, 3 hoặc 21 ký tự, ký tự ngoài `[a-z0-9_]`; email sai hoặc > 254; mật khẩu 7, 129 ký tự, 10 KB; `termsVersion` sai kiểu; JSON hỏng; body > 16 KB | 400 `VALIDATION_FAILED` kèm `details.fields`; mật khẩu quá dài bị chặn **trước khi hash** (đo thời gian phản hồi); JSON hỏng → 400 `INVALID_JSON`; > 16 KB → 413 `PAYLOAD_TOO_LARGE` | A | P0 [R] | NT1-07, NT1-46 |
| TC-P1-AUTH-03 | Trùng tài khoản | 1) Đăng ký lại cùng email/username, khác hoa thường<br>2) 10 request song song cùng email (chế độ I, nới `RL_REGISTER_PER_HOUR_PER_IP`) | 409 `EMAIL_TAKEN` / `USERNAME_TAKEN`; song song đúng 1 tài khoản | A | P0 [R] | NT1-07 |
| TC-P1-AUTH-04 | Trường thừa | Thêm `role`, `isAdmin`, `gold`, `id` vào body | 400 (schema `.strict()`), DB không có giá trị đó | A | P0 [R] | NT1-07 |
| TC-P1-AUTH-05 | Đăng nhập và cookie | 1) Đăng nhập bằng username, rồi bằng email<br>2) Đọc `Set-Cookie`<br>3) Tìm access token trong `localStorage`/`sessionStorage` | 200 `AuthResponse`; cookie `dw_rt`: `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` khi `COOKIE_SECURE=true`; access token không nằm trong storage | A | P0 [R] | NT1-10 |
| TC-P1-AUTH-06 | Không lộ tài khoản | Sai mật khẩu và tài khoản không tồn tại, mỗi loại 20 lần | Cùng 401 `INVALID_CREDENTIALS`, cùng body; thời gian phản hồi không chênh rõ | A | P1 [R] | NT1-09 |
| TC-P1-AUTH-07 | Khoá tạm theo tài khoản (D-13, D-44) | Chế độ I với `LOGIN_LOCK_MIN`, `LOGIN_FAIL_WINDOW_MIN` ngắn: 1) sai 5 lần<br>2) lần 6 mật khẩu đúng<br>3) chờ hết khoá rồi đăng nhập đúng<br>4) chuỗi 4 sai → 1 đúng → 4 sai<br>5) 5 lần sai lần lượt từ `127.0.0.1`, `[::1]`, IP LAN<br>6) 5 lần sai với tài khoản không tồn tại<br>7) trong lúc bị khoá, refresh bằng cookie của một phiên đã đăng nhập trước đó<br>8) sai 4 lần, chờ quá `LOGIN_FAIL_WINDOW_MIN` kể từ lần sai đầu, sai thêm 1 | (2) 429 `TOO_MANY_ATTEMPTS` + `Retry-After`; (3) vào được; (4) không khoá; (5) vẫn khoá dù đổi IP; (6) cũng 429 như tài khoản thật (khoá giả `nx`, không dò được tài khoản); (7) refresh vẫn 200: khoá tạm chỉ chặn đăng nhập, chỉ `BANNED` chặn refresh (D-44); (8) không khoá (cửa sổ cố định tính từ lần sai đầu) | A | P0 [R] | NT1-08 |
| TC-P1-AUTH-08 | Rate limit theo IP | Vượt từng ngưỡng: register 5/giờ, login 20/10 phút, refresh 30/phút, forgot 10/giờ/IP, reset 10/giờ, status 60/phút, API 300/phút; thử thêm `X-Forwarded-For` ngẫu nhiên | 429 `RATE_LIMITED` + `Retry-After` (giây); header giả không né được; hết cửa sổ thì dùng lại được | A | P0 [R] | NT1-09 |
| TC-P1-AUTH-09 | Ghi nhớ đăng nhập | 1) Có "Ghi nhớ": đọc cookie lúc đăng nhập và sau mỗi lần refresh; đóng context rồi mở lại với cookie đã lưu<br>2) Không ghi nhớ: đọc cookie, đọc `auth_sessions.expiresAt` | (1) lúc đăng nhập `Max-Age=2592000`, sau mỗi lần refresh `Max-Age` = thời gian còn lại của phiên (nhỏ dần, không gia hạn); vẫn đăng nhập sau khi mở lại; (2) cookie phiên (không `Max-Age`/`Expires`), server hết hạn sau 12 giờ (`REFRESH_TTL_SESSION_HOURS`) | A | P0 [R] | NT1-10 |
| TC-P1-AUTH-10 | Xoay vòng và phát hiện dùng lại (D-12, D-43) | 1) Đọc cookie `dw_rt`<br>2) Refresh 3 lần, giữ token của mọi thế hệ<br>3) Trình lại token thế hệ N−1; ở một phiên mới, trình lại token N−3<br>4) Sửa 1 ký tự của `mac`; sửa `gen` giữ nguyên `mac`<br>5) Hai request refresh song song cùng một token<br>6) Đọc DB và audit | (1) định dạng `v1.{sid}.{gen}.{nonce}.{mac}`, 129–138 ký tự; (2) mỗi lần `gen` tăng 1; (3) token cũ ở **mọi** thế hệ → 401 `REFRESH_INVALID`, cả `sid` bị thu hồi (token mới nhất cũng 401), audit `auth.refresh.reuse_detected`, socket của phiên nhận `kicked SESSION_REVOKED`; (4) 401 `REFRESH_INVALID`, **không** thu hồi phiên, token thật vẫn refresh được; (5) một request thắng, request thua bị xử lý như dùng lại; (6) DB chỉ có `currentGen` và SHA-256 của token hiện hành | A | P0 [R] | NT1-10 |
| TC-P1-AUTH-11 | Đăng xuất (D-30) | 1) `POST /api/auth/logout` có cookie và `Origin` hợp lệ<br>2) Gửi lại cookie cũ tới refresh<br>3) Gọi API bằng access token cũ còn hạn<br>4) Tab khác dùng chung cookie đang chơi: quan sát socket, rồi kết nối lại bằng access token cũ<br>5) Phiên khác của cùng tài khoản (trình duyệt khác) refresh<br>6) Gọi đăng xuất lần nữa | (1) 204, cookie `Max-Age=0`; (2) 401 `REFRESH_INVALID`; (3) 401 `AUTH_INVALID` ngay request đầu (`auth:revoked:sid`, TTL 905 s); (4) `kicked SESSION_REVOKED` ≤ 1 s, nhân vật lưu + gỡ, kết nối lại → `connect_error AUTH_INVALID`; (5) vẫn refresh được; (6) vẫn 204 | A | P0 [R] | NT1-50 |
| TC-P1-AUTH-12 | Access token hết hạn | Chế độ I `ACCESS_TOKEN_TTL_SEC` ngắn; gọi nhiều API đồng thời sau khi hết hạn | 401 `AUTH_EXPIRED` → client refresh đúng 1 lần cho nhiều 401 đồng thời rồi gọi lại; refresh thất bại → màn đăng nhập | A/M | P1 [R] | NT1-10 |
| TC-P1-AUTH-13 | Quên mật khẩu qua Mailpit | 1) `POST /api/auth/forgot-password` email có thật<br>2) Đọc Mailpit<br>3) Đặt mật khẩu mới qua link<br>4) Đăng nhập bằng mật khẩu mới và cũ<br>5) Lặp (1) với email không tồn tại | Luôn `200 { "ok": true }`, body giống hệt ở (5); mail tới ≤ 5 s với link `${PUBLIC_APP_URL}/reset-password?token=<43 ký tự>`; mới vào được, cũ 401 | A/M | P0 [R] | NT1-11 |
| TC-P1-AUTH-14 | Token đặt lại an toàn | Dùng lại token đã dùng; token hết hạn (`RESET_TOKEN_TTL_MIN` ngắn, chế độ I); sửa 1 ký tự; yêu cầu token mới rồi dùng token cũ; đọc DB; quan sát socket đang mở | 400 `RESET_TOKEN_INVALID` cho mọi trường hợp; DB lưu SHA-256; đặt lại thành công thì mọi phiên bị thu hồi và mọi socket nhận `kicked SESSION_REVOKED` | A | P0 [R] | NT1-11 |
| TC-P1-AUTH-15 | Chống spam mail | 4 yêu cầu cho cùng email trong 1 giờ; 11 yêu cầu từ một IP | Lần 4 theo email và lần 11 theo IP → 429 `RATE_LIMITED`; email không tồn tại cũng bị đếm | A | P1 [R] | NT1-09, NT1-11 |
| TC-P1-AUTH-16 | Thông báo và điều khoản | 1) Mở màn đăng nhập, xem request<br>2) Đọc `GET /api/public/status`<br>3) Nội dung có HTML<br>4) Danh sách rỗng (DB QA)<br>5) Mở modal điều khoản | Dữ liệu từ API (`Cache-Control: no-store`); seed trả đúng 1 `MAINTENANCE` + 1 `EVENT` đang bật, không trả `EVENT` đã tắt; HTML hiển thị dạng chữ; rỗng không vỡ khung; điều khoản từ `GET /api/public/terms`, markdown không cho HTML thô | A/M | P0 [R] | NT1-12 |
| TC-P1-AUTH-17 | Bảo trì và tài khoản bị cấm (D-14, D-31, D-43) | Chế độ I `MAINTENANCE_MODE=true`, restart: 1) đăng ký; đăng nhập và kết nối game bằng `PLAYER` rồi `ADMIN`<br>2) refresh bằng cookie `PLAYER` có từ trước<br>3) tắt bảo trì, restart, refresh lại bằng **chính** cookie đó<br>4) đặt `BANNED` cho tài khoản QA trong DB QA rồi refresh | (1) `PLAYER`: đăng ký và đăng nhập 503 `MAINTENANCE`, socket `connect_error MAINTENANCE`; `ADMIN` vào được; đổi cờ lúc chạy không có tác dụng tới khi restart; (2) 503 `MAINTENANCE`, không `Set-Cookie`, không xoay token; (3) 200, token cũ vẫn dùng được; (4) 403 `ACCOUNT_BANNED`, không xoay token | A | P0 [R] | NT1-12, NT1-10 |
| TC-P1-AUTH-18 | Route cần đăng nhập | Liệt kê route có guard (quét controller); gọi không Bearer, sai chữ ký, `alg: none`, hết hạn | 401 `AUTH_INVALID` (hết hạn: `AUTH_EXPIRED`); không stack trace | A | P0 [R] | NT1-46 |
| TC-P1-AUTH-19 | Thuộc tính form | `autocomplete`, ẩn/hiện mật khẩu, Enter để gửi, bấm gửi 2 lần nhanh | `current-password`/`new-password` đúng; không có 2 request trùng | M | P2 | — |
| TC-P1-AUTH-20 | Kiểm `Origin` ở endpoint dùng cookie | `POST /api/auth/refresh` và `/logout` không có `Origin`, hoặc `Origin: http://evil.test` | 403 `ORIGIN_FORBIDDEN`; cookie không bị xoay | A | P0 [R] | NT1-10 |
| TC-P1-AUTH-21 | Dữ liệu trả về tối thiểu | `GET /api/auth/me`, `AuthResponse` | Chỉ `{ id, username, email, role }`; không có hash, `sid`, trường nội bộ | A | P1 [R] | — |

### 5.4 CHAR – Nhân vật

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-CHAR-01 | Tạo nhân vật 3 tộc, 2 giới tính (D-40) | Tạo HUMAN, SPIRIT, BLOOD, mỗi tộc một nhân vật `MALE` và một `FEMALE` với `appearance` khác nhau; vào game, đọc `player:stats` và cửa sổ Thông tin | Chỉ số cấp 1 khớp `races.ts`: HUMAN HP 200 / KI 200 / ATK 20 / DEF 10 / CRIT 3% / DODGE 3%; SPIRIT 180 / 280 / 16 / 9 / 2% / 4%; BLOOD 170 / 180 / 26 / 8 / 5% / 2%; nam và nữ cùng tộc có chỉ số như nhau; xuất hiện ở `dawn_village` spawn `default` | A/M | P0 [R] | NT1-15 |
| TC-P1-CHAR-02 | Xem trước | Đổi tộc, giới tính "Nam"/"Nữ", `hairStyle` 0..3, `hairColor` 0..3, `outfitColor` 0..2; vào game và nhìn từ client người khác | Preview đổi ≤ 100 ms; sprite trong game dùng cùng texture key với preview, hậu tố `_g0` (nam) / `_g1` (nữ); nhân vật nữ hiện dáng nữ ở preview, trong game và ở client người khác (D-40) | A/M | P1 [R] | NT1-15 |
| TC-P1-CHAR-03 | Luật đặt tên và tên cấm (D-15, D-42) | 1) Tên 2 và 17 ký tự; có khoảng trắng ở giữa; có khoảng trắng hai đầu; ký tự đặc biệt; tiếng Việt có dấu dạng NFC và NFD<br>2) Tên dành riêng ở nhiều dạng: `admin`, `Admin`, `G_M`, `Moderator`, `System`, `server`, `support`, `DragonWorld`, `npc`, `null`, `undefined`, `bot7`, `Bot_123`<br>3) Tên chứa một từ Danh sách A của LEGAL ở giữa (lấy từ danh sách mã hoá của QA)<br>4) Tên chỉ chứa một phần tên dành riêng hoặc giống dạng bot: `admin_vn`, `myadmin`, `Admin2`, `Botanist` | (1) sai luật → 400 `NAME_INVALID` (zod chỉ kiểm kiểu, không phải `VALIDATION_FAILED`); khoảng trắng hai đầu bị trim; NFD được chuẩn hoá NFC; (2) 400 `NAME_RESERVED` (khớp nguyên tên sau khi gấp: bỏ dấu, chữ thường, bỏ `-`, `_`, `.`); (3) 400 `NAME_RESERVED` (so chuỗi con); (4) tạo được, vì lớp 1 chỉ so nguyên tên; UI và server cùng `name-rules.ts` | A | P0 [R] | NT1-13 |
| TC-P1-CHAR-04 | Tên duy nhất | 1) Trùng tên ở tài khoản khác<br>2) Khác hoa thường<br>3) Cùng chữ dạng NFC và NFD<br>4) 10 request song song cùng tên | 409 `NAME_TAKEN` trừ bản đầu; song song đúng 1 thành công | A | P0 [R] | NT1-13 |
| TC-P1-CHAR-05 | Giá trị sai | `race: "ABC"`; `hairStyle: 4`; `hairColor: -1`; `outfitColor: 3`; thiếu `appearance.gender`; `gender` là `"OTHER"`, `"male"`, `0`; sai kiểu | 400 `VALIDATION_FAILED`, không tạo bản ghi | A | P0 [R] | NT1-15 |
| TC-P1-CHAR-06 | Client tự gửi chỉ số/vị trí | Body tạo nhân vật kèm `hp`, `level`, `gold`, `x`, `y`, `mapId` | 400 (`.strict()`); chỉ số do server cấp | A | P0 [R] | NT1-15 |
| TC-P1-CHAR-07 | Tối đa 3 nhân vật | 1) Tạo đến 3<br>2) Tạo thêm qua UI và API<br>3) Khi đang có 2, gửi 10 request song song | Thứ 4 → 409 `CHARACTER_LIMIT`; UI giải thích; song song đúng 1 thành công (các request còn lại 409 hoặc 429 `RATE_LIMITED` do 10/giờ/tài khoản) | A | P0 [R] | NT1-14 |
| TC-P1-CHAR-08 | Danh sách | `GET /api/characters` ở 2 tài khoản | `{ characters, maxCharacters }`; chỉ nhân vật còn sống của mình, sắp theo `createdAt` tăng dần | A/M | P0 [R] | NT1-14 |
| TC-P1-CHAR-09 | Chọn và vào game | Chọn nhân vật đã chơi | Vào đúng map và vị trí đã lưu | A/M | P0 [R] | NT1-31 |
| TC-P1-CHAR-10 | Xoá mềm | 1) `DELETE /api/characters/:id` với `confirmName` sai hoa thường, sai chữ, đúng<br>2) Tạo lại cùng tên<br>3) Kết nối socket bằng id đã xoá | (1) 400 `CONFIRM_NAME_MISMATCH`, đúng → 204; (2) thành công ngay; (3) `connect_error CHARACTER_NOT_FOUND` | A/M | P0 [R] | NT1-14 |
| TC-P1-CHAR-11 | IDOR | Tài khoản B xoá, dùng làm `characterId` handshake, gọi dev tool với id của A | 404 `CHARACTER_NOT_FOUND`, giống hệt id không tồn tại; socket `CHARACTER_NOT_FOUND` | A | P0 [R] | NT1-14 |
| TC-P1-CHAR-12 | Xoá nhân vật đang online | Nhân vật đang chơi ở tab 1, xoá ở tab 2 | Tab 1 nhận `kicked CHARACTER_DELETED`, về CharacterSelect; người khác thấy `entity:despawn` | A/M | P1 [R] | — |
| TC-P1-CHAR-13 | Giới hạn từ config | Chế độ I `MAX_CHARACTERS_PER_ACCOUNT=2`, restart | Thứ 3 → 409; `maxCharacters: 2` | A | P0 [R] | NT1-42 |
| TC-P1-CHAR-14 | XSS/SQL trong tên | `<img src=x onerror=alert(1)>`, `' OR 1=1--`, `{{7*7}}` | 400 `NAME_INVALID` (regex không cho `<`, `'`, khoảng trắng) | A | P0 [R] | NT1-13 |
| TC-P1-CHAR-15 | Biên Unicode | Tên có chữ Cyrillic giống Latin, chữ Hy Lạp, chữ toàn khổ, chữ số mũ `²`, số La Mã `Ⅻ`, chữ ngoài BMP, chữ `İ`, zero-width, emoji | 400 `NAME_INVALID` (bộ chữ chỉ gồm Latin, chữ tiếng Việt NFC, `0–9`, `_`; kiểm lại sau lowercase); không có 500 | A | P1 [R] | NT1-13 |
| TC-P1-CHAR-16 | Rate limit nhân vật | 11 lần tạo, 11 lần xoá trong 1 giờ (chế độ I) | Lần 11 → 429 `RATE_LIMITED` | A | P1 | — |
| TC-P1-CHAR-17 | Seed bot bỏ qua kiểm tên cấm (D-42) | Sau `pnpm seed:bots`, đọc tên nhân vật của `bot001`…; qua API tạo nhân vật tên `bot123` | Seed ghi thẳng tên nhân vật bot (không qua `toCharacterName`), kể cả tên khớp mẫu `bot` + chữ số; người chơi tạo `bot123` → 400 `NAME_RESERVED` | A | P1 | NT1-13, NT1-41 |

### 5.5 WLD – Bản đồ, vật lý, camera, cổng, âm thanh

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-WLD-01 | Kiểm tĩnh 2 map | `qa/static/map-lint.mjs` trên `packages/shared/content/maps/*.tmj`; đối chiếu `validate-map.spec.ts` | `dawn_village` 120×20 tile (3840×640 px) "Làng Bình Minh", `windy_meadow` 140×24 tile "Đồng Cỏ Gió"; tile 32; mỗi map có spawn `default`; portal trỏ tới map/spawn có thật; spawn không nằm trong tile rắn hay trên portal; có thuộc tính `version`, `music`, parallax | A | P0 [R] | NT1-16 |
| TC-P1-WLD-02 | Trọng lực | Đi ra mép vực, rơi từ điểm cao nhất; ghi `vy` qua snapshot | Gia tốc 1800 px/s², vận tốc rơi tối đa 900 px/s; tiếp đất đúng mặt sàn, không rung | A/M | P0 [R] | NT1-17 |
| TC-P1-WLD-03 | Va chạm | Chạy vào tường hai chiều; nhảy đụng trần; nhảy lên platform một chiều (tile 2) từ dưới; rơi 900 px/s (45 px/bước) xuống sàn dày 1 tile | Không xuyên tile rắn; platform chỉ đỡ khi đang rơi; không xuyên sàn khi rơi nhanh; tường vô hình hai bên map | A/M | P0 [R] | NT1-17 |
| TC-P1-WLD-04 | Nhảy | Nhảy khi đứng đất; nhảy trong 100 ms sau khi rời mép (coyote 2 tick); bấm nhảy 100 ms trước khi chạm đất (buffer 2 tick); bấm liên tục khi đang bay | Đỉnh nhảy 107 ± 2 px (106,75 px theo tích phân hình thang); coyote và buffer hoạt động đúng 2 tick; không nhảy đôi | A/M | P0 [R] | NT1-17 |
| TC-P1-WLD-05 | Rơi khỏi đáy map | Ở `windy_meadow`, đi từ spawn `from_dawn_village` sang phải rồi rơi xuống hố (cột tile 114–116, x 3648–3744; A-214) | `map:enter { reason: 'respawn' }` về spawn `default`, cùng `mapId` và `instanceId` (D-38) | A/M | P1 [R] | NT1-19 |
| TC-P1-WLD-06 | Camera | 1366×768, 1920×1080, 740×360, resize; đi tới 4 góc map | Không lộ vùng ngoài map; zoom = clamp(chiều cao CSS / 640, 1, 3) × DPR | A/M | P0 [R] | NT1-18 |
| TC-P1-WLD-07 | Parallax 2 lớp | Di chuyển ngang toàn map, chụp màn hình ở hai đầu | `far` 0.15, `near` 0.45; không hở mép, không đường nối | A/M | P1 [R] | NT1-18 |
| TC-P1-WLD-08 | Chuyển map qua portal | Đi vào portal 10 lần mỗi chiều; đọc `__DW_DEBUG__.transition` | Fade-out 300 ms → `map:enter { reason: 'portal' }` → `map:ready` ack → fade-in; `fadeInDoneAt − mapEnterAt` ≤ 2 s trên localhost; không có `move:input` nào gửi đi từ `map:enter` tới ack | A/M | P0 [R] | NT1-19 |
| TC-P1-WLD-09 | Server quyết định portal | Ghi frame khi chạm portal; đọc `characters.mapId` | Không có event C→S nào xin chuyển map; DB đổi `mapId` | A | P0 [R] | NT1-19 |
| TC-P1-WLD-10 | Tải asset theo map | Ghi network ở `dawn_village`; qua lại 10 vòng; đọc `__DW_DEBUG__.textureCount` | Không có request tới `windy_meadow.tmj` khi ở `dawn_village`; vào map mới chỉ tạo texture còn thiếu; sau 10 vòng số texture không tăng; không có 404 | A | P0 [R] | NT1-20 |
| TC-P1-WLD-11 | Prediction khớp server (P1-42) | Chơi bình thường 120 s trên localhost (chạy, đi bộ, nhảy, đứng); đọc `__DW_DEBUG__.self` | `correctionsOver2Px` ≤ 2 trong 120 s; `self.snaps` = 0; ở trạng thái ổn định (A-304, D-49) `predicted` lệch `server` ≤ 33 px | A | P0 [R] | NT1-23 |
| TC-P1-WLD-12 | Không phụ thuộc FPS | Chạy ở FPS cao và CPU throttle 4× | Tốc độ như nhau; client bù tối đa `CLIENT_MAX_STEPS_PER_FRAME` = 4 bước/frame; không chỉnh vị trí liên tục | A | P1 | NT1-17 |
| TC-P1-WLD-13 | Tab chạy nền | Đang nhảy thì chuyển tab 30 s, quay lại | Client ngừng gửi input; sau 10 tick server bước trung tính (rơi xuống rồi đứng yên); quay lại thì input bình thường, không chạy nhanh hơn (ngân sách ≤ 25, R1-11) | A/M | P1 [R] | NT1-28 |
| TC-P1-WLD-14 | Cooldown portal (D-38) | Vừa `map:enter` xong đã chồng lên portal (spawn sát portal hoặc quay lại ngay) | Trong `PORTAL_COOLDOWN_MS` = 1000 ms: không chuyển, không đẩy lùi, không `system:notice` | A | P0 [R] | NT1-19 |
| TC-P1-WLD-15 | Map đích đầy (D-38) | Chế độ I `MAP_INSTANCE_CAPACITY=1`, `MAX_INSTANCES_PER_MAP=1`: A ở `windy_meadow`, B chạy vào portal và đứng đè lên portal 3 s; C kết nối thẳng vào nhân vật đã lưu ở `windy_meadow` | B bị đẩy ra sát ngoài portal, `vx = 0`, nhận `system:notice` `warning` "... đang đầy, hãy thử lại sau" tối đa 1 lần mỗi 1000 ms; khu không bao giờ vượt 1 người; C nhận `connect_error SERVER_FULL` | A | P0 [R] | NT1-19 |
| TC-P1-WLD-16 | Chưa đạt `minLevel` (D-38) | GĐ1 cả hai portal thật có `minLevel` = 1 nên hộp đen không tạo được; QA đọc và chạy test integration `portal` (map fixture `minLevel` > 1) | Có test cho nhánh này; thông báo "Cần đạt cấp {minLevel} để vào {tên bản đồ}", đẩy lùi, tối đa 1 lần/1000 ms | M | P1 [R] | NT1-19 |
| TC-P1-WLD-17 | Respawn giữ khu (D-38) | Chế độ I `MAP_INSTANCE_CAPACITY=1`, `MAX_INSTANCES_PER_MAP=2`: A qua cổng trước vào `windy_meadow:1`, B qua cổng sau vào `windy_meadow:2`; B rơi xuống hố của `windy_meadow` (A-214) | B nhận `map:enter { reason: 'respawn' }` với `instanceId` vẫn là `windy_meadow:2`; A (khu 1) không nhận `entity:spawn` của B | A | P1 [R] | NT1-19 |
| TC-P1-WLD-18 | Âm thanh (D-45) | Vào game, chưa thao tác gì; thao tác đầu tiên; nhảy; bấm nút; đổi map; kéo riêng thanh âm lượng nhạc và thanh hiệu ứng; tải lại trang | Chưa thao tác thì không phát; sau thao tác đầu tiên có nhạc nền theo thuộc tính `music` của từng map; có tiếng nhảy và tiếng bấm nút; hai thanh âm lượng nhạc và hiệu ứng tách riêng, đổi gain thật, lưu `localStorage`, giữ sau khi tải lại | M | P1 [R] | NT1-34 |

### 5.6 MP – Multiplayer, đồng bộ, room, lưu vị trí

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-MP-01 | Handshake theo [PROTOCOL.md](../PROTOCOL.md) mục 2.2 | Kết nối `/game` với: không `auth`; token rỗng/ngắn; sai chữ ký; `alg: none`; ký bằng secret khác; token hết hạn; `sid` đã thu hồi; `protocolVersion: 2`; `clientVersion` thấp hơn `MIN_CLIENT_VERSION`; `characterId` không phải UUID, của tài khoản khác, đã xoá; tài khoản `BANNED` (DB QA); map đã đủ khu (WLD-15); Redis dừng (NET-06); cả transport websocket và polling | `connect_error` đúng mã: `AUTH_INVALID` / `AUTH_EXPIRED` / `PROTOCOL_MISMATCH` / `CHARACTER_NOT_FOUND` / `ACCOUNT_BANNED` / `SERVER_FULL` / `INTERNAL`; không nhận event nào; không tạo entity, không ghi `presence:acc:{accountId}`, `socket.active === false`; polling cho cùng mã và cùng kết quả | A | P0 [R] | NT1-49 |
| TC-P1-MP-02 | Hai người chơi thấy nhau | A, B ở 2 context tách biệt (thủ công: `localhost` và `127.0.0.1`), cùng khu | Thấy nhau ≤ 1 s, có tên + cấp trên đầu | A/M | P0 [R] | NT1-22 |
| TC-P1-MP-03 | Mượt theo D-01, đo theo D-49 | A chạy, nhảy, rơi 2 phút; B đo bằng `__DW_DEBUG__.smoothness` (A-303, A-304); 2 s đầu sau `session:welcome`/`map:enter` không tính | (a) Trễ nội suy đo tại thời điểm áp dụng mỗi `world:snapshot`, công thức PROTOCOL mục 7.4: mọi mẫu trong 70–130 ms (chuỗi theo frame `interpDelayFrameMs` chỉ để tham khảo, không phải cổng); (b) không bước > 32 px giữa 2 frame vẽ liên tiếp, nhân vật mình không có lần snap; (c) mọi cửa sổ 1 s có FPS ≥ 55; (d) ở trạng thái ổn định (định nghĩa của A-304) vị trí hiển thị lệch server ≤ 33 px, cả mình và người khác; anim `IDLE`/`WALK`/`RUN`/`JUMP`/`FALL` và hướng mặt đúng `deriveAnim`. Số đo chính thức lấy ở `pnpm test:perf` (GPU, A-353); QA báo cáo kèm các số ở mục 5.6.1 | A/M | P0 [R] | NT1-23, NT1-24 |
| TC-P1-MP-04 | Prediction khi mạng trễ | Thêm trễ 150 ± 50 ms qua net-chaos | Input của mình phản hồi ngay; chỉnh vị trí: < 0,5 px bỏ qua, ≤ 64 px làm mượt trong 100 ms, > 64 px snap | A/M | P1 [R] | NT1-23 |
| TC-P1-MP-05 | Đổi map | A qua portal; B ở map cũ; C ở map mới | B thấy A biến mất ≤ 1 s; C thấy A xuất hiện | A/M | P0 [R] | NT1-25 |
| TC-P1-MP-06 | Cách ly room | Script ghi mọi frame của client ở map 1 khi map 2 có chạy và chat | 0 snapshot/spawn/chat của map 2 | A | P0 [R] | NT1-25 |
| TC-P1-MP-07 | AOI | Hai client ở `dawn_village` cách nhau 1400 px, tiến lại tới 900 px, dao động 1000–1200 px 20 lần, rồi rời ra 1300 px; chế độ I `AOI_RADIUS_X=500` | Spawn khi \|dx\| ≤ 1000 (và \|dy\| ≤ 700); despawn khi \|dx\| > 1200; dao động 1000–1200 sinh 0 cặp spawn/despawn; env mới có hiệu lực sau restart. Ngưỡng dy không với tới được trên 2 map GĐ1 (cao 640 và 768 px) nên chỉ kiểm qua unit test | A | P0 [R] | NT1-26, NT1-42 |
| TC-P1-MP-08 | Vào sau | A đang chạy; B mới vào | Sau ack `map:ready`, B nhận `entity:spawn` có A ở đúng vị trí hiện tại | A | P0 [R] | NT1-22 |
| TC-P1-MP-09 | Người chơi rời đi | 1) A đăng xuất / đóng tab (`client namespace disconnect`)<br>2) A mất mạng có FIN (`transport close`)<br>3) A mất mạng im lặng | (1) B thấy biến mất ≤ 1 s (D-26); (2) cờ `LINKDEAD`, thực thể giữ 10 s (rơi nếu đang trên không rồi đứng yên) rồi despawn; (3) ≤ khoảng 20 s (ping 5 + 5 s, grace 10 s) | A | P0 [R] | NT1-30 |
| TC-P1-MP-10 | Một socket mỗi tài khoản | Cùng tài khoản kết nối lần 2: cùng nhân vật; khác nhân vật | Socket cũ nhận `kicked LOGGED_IN_ELSEWHERE` ≤ 1 s; cùng nhân vật: chuyển sang socket mới, người khác không thấy despawn; khác nhân vật: nhân vật cũ lưu + gỡ; không bao giờ có 2 entity của 1 nhân vật | A | P0 [R] | NT1-29 |
| TC-P1-MP-11 | Hai tài khoản cùng trình duyệt (D-27) | Tab 1 đăng nhập A, tab 2 đăng nhập B; chế độ I `ACCESS_TOKEN_TTL_SEC` nhỏ để tab 1 phải refresh | Tab 1 bỏ token vừa nhận, đăng xuất, ngắt socket, hiện "Phiên đăng nhập đã thay đổi ở tab khác"; không gọi `/api/auth/logout`; không gửi thêm input nào cho nhân vật của A | A/M | P0 [R] | NT1-48 |
| TC-P1-MP-12 | Server sập | Chạy 10 s, `taskkill /F` server, bật lại, đăng nhập | Vị trí lệch ≤ 2200 px (1 chu kỳ lưu 10 s ở 220 px/s); 10/10 | A | P0 [R] | NT1-31 |
| TC-P1-MP-13 | Lưu vị trí khi thoát, 3 cách | Qua portal sang `windy_meadow`, đứng yên trên nền, ghi `__DW_DEBUG__.self.server`; thoát bằng (a) đăng xuất trong Cài đặt, (b) đóng tab, (c) cắt transport và chờ quá grace 10 s; đọc DB; đăng nhập lại cùng nhân vật | Dòng `characters` có vị trí lúc thoát ≤ 1 s sau khi ngắt ở (a), (b) và ≤ 1 s sau khi hết grace ở (c); `map:enter` có `mapId` = `windy_meadow`, `spawn` lệch ≤ 32 px; 10/10 mỗi cách | A | P0 [R] | NT1-51 |
| TC-P1-MP-14 | Tắt server bình thường | 2 người online; server chạy `node --enable-source-maps dist/main.js` trong console riêng (A-299); Ctrl+C thật (phía QA: `qa/tools/send-ctrl-c.ps1` gửi `CTRL_C_EVENT` qua `AttachConsole`, chạy cả kịch bản bằng `qa/tools/m4-shutdown.ps1`); bật lại | Log `shutdown.complete`, mã thoát 0 (lưu đủ, D-52), thoát trong 15 s; cả hai nhận `kicked SERVER_SHUTDOWN`, hiện `reconnect-overlay`, tự kết nối lại có backoff, vị trí lệch ≤ 32 px; 10/10. Bằng chứng nghiệm thu: integration tiến trình con của đội dev (A-301) cộng demo Ctrl+C thật; script của QA là bằng chứng bổ sung | A | P0 [R] | NT1-31 |
| TC-P1-MP-15 | Tên và cấp trên đầu | Tên dài 16 ký tự, 2 người đứng chồng nhau | Nhãn bám sprite, đọc được | M | P1 [R] | NT1-22 |
| TC-P1-MP-16 | 3 người nhất quán | A, B, C cùng khu, so vị trí từng người trên 3 màn hình | Lệch chỉ do trễ nội suy | A | P1 | NT1-23 |
| TC-P1-MP-17 | Chuyển map liên tục | Qua lại 10 lần; đọc `GET /api/dev/metrics` | Không nhân đôi entity; số room/entity về đúng | A | P1 [R] | NT1-25 |
| TC-P1-MP-18 | Snapshot | Ghi frame 60 s, kể cả lúc đứng một mình | 20 ± 1 `world:snapshot`/s, kể cả khi `entities` rỗng; mỗi gói có tick và `ackSeq`; mỗi entity có keyframe ≥ 1 lần/s (`SNAPSHOT_KEYFRAME_TICKS` = 20) | A | P0 [R] | NT1-27 |
| TC-P1-MP-19 | Thứ tự event sau kết nối | Ghi frame từ lúc kết nối | `session:welcome` (protocolVersion 1, tickRate 20, `resumed`, `you`, `limits`) → `map:enter` → `map:ready` ack → `entity:spawn` → `player:stats` → `system:notice` (chỉ khi `resumed: false`) → `world:snapshot` ([PROTOCOL.md](../PROTOCOL.md) mục 2.7) | A | P1 [R] | NT1-47 |
| TC-P1-MP-20 | Treo máy | Chế độ I `IDLE_TIMEOUT_MS=60000`: đứng yên (chỉ gửi `buttons = 0`), không chat | Sau 60 s nhận `kicked IDLE_TIMEOUT`, nhân vật lưu + gỡ | A | P1 | — |
| TC-P1-MP-21 | `entity:update` | Đổi EXP qua dev tool làm lên cấp | Người trong AOI và chính chủ nhận `entity:update { eid, level }`, nhãn đổi | A | P1 | NT1-33 |
| TC-P1-MP-22 | Nút "Về chọn nhân vật" (D-50) | A, B cùng khu; A đi tới vị trí lạ, ghi `__DW_DEBUG__.self.server`; A mở Cài đặt (O hoặc `hud-btn-settings`), bấm `settings-to-character-select`; sau đó bấm `char-play` vào lại | A về màn Chọn nhân vật mà không phải đăng nhập lại (phiên còn: `POST /api/auth/refresh` vẫn 200); socket đóng trước (`client namespace disconnect`, D-26): B thấy A biến mất ≤ 1 s và chưa từng thấy cờ `LINKDEAD`; dòng `characters` có vị trí lúc thoát; vào lại đúng vị trí đó (lệch ≤ 32 px) | A/M | P0 [R] | NT1-30, NT1-51 |

#### 5.6.1 Số QA đo và báo cáo kèm NT1-23, NT1-25 (không phải ngưỡng)

Theo D-49, ngưỡng của NT1-23 chỉ gồm các cổng ở MP-03; chỉ trưởng dự án đặt ngưỡng mới. Các số dưới đây QA đo ở mỗi lượt nghiệm thu và ghi vào báo cáo, để phát hiện chỗ cách đo hiện tại không thấy:

| Số đo | Lý do | Nguồn | Ghi trong báo cáo |
|---|---|---|---|
| Số frame phải ngoại suy hoặc đứng ở trạng thái ổn định (`renderTick` vượt snapshot mới nhất) và thời gian ngoại suy dài nhất | Mẫu (a) đo lúc áp dụng snapshot nằm ở đỉnh răng cưa 50–100 ms, không thấy lúc nội suy cạn dữ liệu | `__DW_DEBUG__.smoothness` của B, hoặc bộ ghi trong trang của QA | Số frame, ms dài nhất, % CPU lúc đo |
| Số frame bị loại khỏi phép đo theo A-304 (frame đầu sau `entity:spawn`, hai mẫu server lệch > 96 px, frame có `session:welcome`/`map:enter`) | Không có trần thì một lỗi tạo nhiều gián đoạn sẽ tự loại mình khỏi phép đo | như trên | Số frame bị loại theo từng lý do, so với số sự kiện spawn/teleport thật |
| Độ lệch lớn nhất giữa vị trí hiển thị và server khi nhảy hoặc rơi | (d) chỉ tính ở trạng thái ổn định; lệch theo trục y lúc nhảy không được kiểm | như trên | px lớn nhất, kèm trạng thái anim lúc đó |
| Số mẫu `interpDelayMs` âm và giá trị nhỏ nhất | Đã thấy mẫu âm tới −697 ms ở dev khi máy bận (smoke M4); cần biết là khởi động hay lỗi | như trên | Số mẫu âm, nhỏ nhất, thời điểm so với `session:welcome` |
| NT1-25 (MP-05): mốc bắt đầu theo tick server lúc A chạm cổng | Mốc hiện tại lấy lúc trang A nhận `map:enter`, nên số đo gần 0 hoặc âm (perf M4: −3 ms) và không bắt được server quyết định chậm | tick trong `map:enter`/snapshot của A so với tick lúc B nhận `entity:despawn` | ms theo tick server, cạnh số đo hiện tại |

### 5.7 CHAT – Chat bản đồ

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-CHAT-01 | Chat cùng khu | A gửi `chat:send { channel: 'map', text }` | Ack `{ ok: true }`; cả khu (kể cả A, không giới hạn AOI) nhận `chat:message { channel: 'map', from: { eid, name }, text, ts }`; A thấy tin đúng 1 lần | A/M | P0 [R] | NT1-32 |
| TC-P1-CHAT-02 | Không lọt sang khu/map khác | C ở map 2, D ở khu 2 cùng map | Không nhận | A | P0 [R] | NT1-32 |
| TC-P1-CHAT-03 | Validate nội dung | Rỗng, chỉ khoảng trắng, 200 và 201 code point sau chuẩn hoá, 401 code unit thô, ký tự điều khiển | Rỗng → ack `CHAT_EMPTY`; 201 → `CHAT_TOO_LONG`; > 400 thô → `INVALID_PAYLOAD`; không vỡ khung | A | P0 [R] | NT1-32 |
| TC-P1-CHAT-04 | Rate limit | 20 tin trong 2 s; reconnect giữa chừng | Tin 6 trong 10 s → ack `RATE_LIMITED` + `retryAfterMs`, người gửi thấy thông báo; bộ đếm không reset khi reconnect (gắn PlayerEntity); vi phạm tính ≤ 1 lần/s | A | P0 [R] | NT1-32 |
| TC-P1-CHAT-05 | XSS | `<img src=x onerror=alert(1)>`, `<script>`, link, markdown, ký tự điều khiển/zero-width | Hiển thị dạng chữ ở `chat-log` (và dòng xem nhanh khi khung thu gọn); không có phần tử HTML nào được tạo từ nội dung tin; không chạy script. GĐ1 không có bong bóng chat trên đầu nhân vật (D-51, A-313); bong bóng thuộc GĐ6, có đặc tả riêng, ngoài phạm vi ca này | A/M | P0 [R] | NT1-32 |
| TC-P1-CHAT-06 | Giả mạo người gửi | `chat:send` kèm `from`, `name`, `characterId` | `INVALID_PAYLOAD` (`.strict()`); `from` luôn lấy từ phiên | A | P0 [R] | NT1-32 |
| TC-P1-CHAT-07 | Unicode | Tiếng Việt, emoji, RTL override, zalgo, zero-width | Hiển thị đúng hoặc được làm sạch theo [PROTOCOL.md](../PROTOCOL.md) mục 11.4; không vỡ bố cục | A/M | P2 | — |
| TC-P1-CHAT-08 | Chat không làm nhân vật chạy | Enter mở chat, gõ "aaddd   ", Enter gửi, Esc đóng | Nhân vật đứng yên khi gõ (client vẫn gửi `buttons = 0`); đóng chat thì phím hoạt động lại | A/M | P0 [R] | NT1-35 |
| TC-P1-CHAT-09 | Không lưu lịch sử | Gửi tin, rồi người khác vào khu; gửi 150 tin (chế độ I nới rate) | Người vào sau thấy 0 tin cũ; `chat-log` giữ tối đa 100 dòng (A-93) | A/M | P1 [R] | NT1-32 |
| TC-P1-CHAT-10 | Ack không về | Ngắt mạng ngay sau khi gửi | Sau `ACK_TIMEOUT_MS` = 5000 ms hiện "Không gửi được, thử lại"; không tự gửi lại | A/M | P2 | — |
| TC-P1-CHAT-11 | Chat khi chưa ở trong map (D-29) | Gửi `chat:send` trước `map:ready` và trong lúc `LOADING` (script) | Ack `NOT_IN_GAME` và tính vi phạm; UI không gửi trong lúc chuyển map và giữ chữ trong `chat-input` | A | P0 [R] | NT1-28 |

### 5.8 HUD – Thanh chỉ số, cửa sổ, thông báo

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-HUD-01 | HUD lấy từ `player:stats` | So `hud-hp-bar`, `hud-ki-bar`, `hud-exp-bar` và cửa sổ Thông tin (vàng, D-34) với payload | Khớp tuyệt đối; số lớn (`exp`, `gold`...) nhận dạng chuỗi | A/M | P0 [R] | NT1-33 |
| TC-P1-HUD-02 | Đổi phía server | `POST /api/dev/characters/:id/stats { hp, ki, exp }` bằng chủ nhân vật, bằng `ADMIN`, bằng tài khoản khác; tắt `DEV_TOOLS` hoặc `NODE_ENV` khác `development` | Chủ/ADMIN: HUD đổi ≤ 500 ms, DB đổi, audit `dev.stats.set`; tài khoản khác → 404 `CHARACTER_NOT_FOUND`; tắt cờ → 404 `NOT_FOUND`. Sửa state ở client qua console không đổi giá trị server | A/M | P0 [R] | NT1-33 |
| TC-P1-HUD-03 | Bảng EXP tạm (D-37) | Đặt `exp` = 0, 99, 100, 299, 300, ngưỡng cấp 100 | `level` và `expToNext` theo `expThreshold(n) = 50 × n × (n − 1)` (cấp 2 = 100, cấp 3 = 300); thanh EXP = `(exp − expThreshold(level)) / (expToNext − expThreshold(level))` kẹp 0..1; cấp 100 thì thanh đầy (`expToNext = exp`) | A | P0 [R] | NT1-33 |
| TC-P1-HUD-04 | Thông báo hệ thống | Kích hoạt: mất kết nối, kết nối lại, rate limit chat, thông báo bảo trì/sự kiện khi vào game lần đầu, portal bị chặn | `system-notice` hiện đúng lúc, mặc định 5000 ms hoặc `ttlMs`; `reconnect-overlay` khi mất kết nối; thông báo `maintenance` được chép vào khung chat kênh `system`; không chặn thao tác | M | P1 [R] | — |
| TC-P1-HUD-05 | Bố cục | 1366×768, 1920×1080, 740×360; đo diện tích HUD ở 1280×720 khi chat thu gọn | Không chồng joystick/nút; HUD ≤ 15% diện tích ở 1280×720 | A/M | P0 [R] | NT1-18 |
| TC-P1-HUD-06 | Cấp nhất quán | So cấp ở HUD, trên đầu, danh sách nhân vật | Giống nhau | M | P2 | — |
| TC-P1-HUD-07 | Mini-map | Đếm `hud-minimap-self`, `hud-minimap-player`, `hud-minimap-portal` trong `hud-minimap` khi có 0, 1, 3 người trong AOI; di chuyển; qua cổng | Đúng 1 điểm mình, 1 điểm cho mỗi người trong AOI, 1 điểm cho mỗi portal của map; `data-world-x`/`data-world-y` của điểm mình khớp vị trí server, điểm portal nằm trong vùng portal của `.tmj`; `data-map-width`/`data-map-height` của khung bằng kích thước map hiện tại (A-235) | A | P0 [R] | NT1-21 |
| TC-P1-HUD-08 | Cửa sổ C/M/O | Mở Thông tin nhân vật (C, `character-info-window`), Bản đồ thế giới (M, `world-map-window`), Cài đặt (O); bấm lại phím, nút HUD, nút đóng `-close`, Esc | Thông tin chỉ đọc, 13 dòng `character-info-*` có `data-value` gốc khớp `player:stats` (A-266); bản đồ có 2 `world-map-node`, đúng 1 nút `aria-current="location"` chứa `world-map-current`; khi cửa sổ mở phím di chuyển bị khoá (A-224); Cài đặt (từ M4, P1-46, A-215): âm lượng nhạc và âm lượng hiệu ứng riêng (D-45), hiện tên, chế độ điều khiển auto/PC/mobile, đăng xuất, đều có tác dụng thật; trước M4 không có phím O, nút hay cửa sổ Cài đặt (D-07) | A/M | P0 [R] | NT1-34, NT1-35 |
| TC-P1-HUD-09 | Ping, tên map + khu | Đọc `hud-ping`, tên map | Ping khớp `__DW_DEBUG__.pingMs`; hiện tên map và số khu | M | P2 | — |

### 5.9 CTL – Điều khiển PC

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-CTL-01 | Phím di chuyển | A/D, ←/→; Space, W, ↑; giữ Shift; bấm trái và phải cùng lúc | Chạy 220 px/s, đi bộ 110 px/s (sai số ≤ 1%); nhảy; hành vi 2 hướng theo spec, không giật | A/M | P0 [R] | NT1-35 |
| TC-P1-CTL-02 | Kẹt phím khi mất focus | Giữ D rồi Alt+Tab | Nhân vật dừng trên mọi màn hình ≤ 200 ms | A/M | P0 [R] | NT1-35 |
| TC-P1-CTL-03 | Phím không cuộn trang | Space, mũi tên | Trang không cuộn; F5, Ctrl+R vẫn hoạt động | A/M | P0 [R] | NT1-35 |
| TC-P1-CTL-04 | Bộ gõ tiếng Việt | Bật Telex/VNI, chơi bằng A/D | Vẫn di chuyển (dùng `code`), hoặc README ghi hạn chế | M | P2 | — |
| TC-P1-CTL-05 | Phím chức năng và focus | Enter mở/gửi chat, Esc đóng cửa sổ, C/M/O; bấm vào HUD rồi lại canvas | Đúng chức năng; phím hoạt động lại ngay sau khi đóng cửa sổ | A/M | P0 [R] | NT1-35 |

### 5.10 MOB – Mobile

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-MOB-01 | Màn hình ngang | 740×360 (built-in), Playwright `Pixel 7 landscape`, `iPhone 13 landscape`; desktop dùng chuột | `pointer: coarse`: có `joystick` động nửa trái, `btn-jump`, nút menu; desktop chuột: không hiện | A/M | P0 [R] | NT1-36 |
| TC-P1-MOB-02 | Joystick | Đọc `JOYSTICK_RADIUS_PX`, `JOYSTICK_DEAD_ZONE`, `JOYSTICK_WALK_THRESHOLD` từ `apps/client/src/input/joystick.ts` và đối chiếu tài liệu (56 CSS px, 15 %, 50 %; A-227); kéo ngang 10 %, 30 %, 80 % bán kính, sang trái, ra ngoài vùng (3 lần bán kính), kéo dọc, nhả | Dưới 15 % đứng yên, 15–50 % đi bộ 110 px/s, từ 50 % chạy 220 px/s (đo theo bước mỗi input như A-275); đế `joystick-base` hiện tại điểm chạm; kéo ra ngoài vẫn điều khiển; kéo dọc không di chuyển; nhả thì dừng | A/M | P0 [R] | NT1-36 |
| TC-P1-MOB-03 | Đa chạm | Giữ joystick và chạm `btn-jump` cùng lúc (CDP) | Vừa chạy vừa nhảy | A | P0 [R] | NT1-36 |
| TC-P1-MOB-04 | Trình duyệt không chiếm thao tác | Cuộn, pinch, double-tap, kéo tải lại, nhấn giữ; kiểm CSS `touch-action: none`, `overscroll-behavior`, `user-select`, meta viewport | Không cuộn, zoom, tải lại, menu ngữ cảnh, bôi đen | A/M | P0 [R] | NT1-36 |
| TC-P1-MOB-05 | Màn dọc | 375×812 rồi xoay ngang | `rotate-device-overlay` hiện, điều khiển tạm dừng; xoay lại không tải lại trang | A/M | P0 [R] | NT1-36 |
| TC-P1-MOB-06 | Form trên mobile | Đăng ký, đăng nhập, tạo nhân vật bằng bàn phím ảo | Không vỡ bố cục; ô nhập `font-size` ≥ 16px | M | P1 | — |
| TC-P1-MOB-07 | Chat trên mobile | Mở chat, gõ, gửi, đóng | Joystick không kích hoạt khi đang gõ | M | P1 | — |
| TC-P1-MOB-08 | Nút toàn màn hình | Chromium (có Fullscreen API) và WebKit/iOS giả lập, chế độ cảm ứng và desktop | `btn-fullscreen` 48×48 ở hàng nút góc trên phải chỉ hiện ở chế độ cảm ứng và khi `document.fullscreenEnabled` (A-226); bấm thì vào toàn màn hình thật, bấm lại thì thoát | A/M | P1 [R] | NT1-34 |
| TC-P1-MOB-09 | Chế độ điều khiển | Đổi Cài đặt auto/PC/mobile trên desktop và mobile | Giao diện điều khiển đổi theo, dùng được | M | P2 | — |
| TC-P1-MOB-10 | 30 người trên mobile giả lập | `SEED_BOT_COUNT=30` + `pnpm seed:bots`, `RL_LOGIN_PER_10MIN_PER_IP=1000`, 30 bot `--spread 600`; Chromium 740×360, CPU 4× | ≥ 30 fps; không có thiết bị thật thì ghi rủi ro (R1-05) | A | P0 [R] | NT1-37 |
| TC-P1-MOB-11 | Kích thước nút, safe-area | Đo bounding box của nút cảm ứng; giả lập tai thỏ | Mọi nút ≥ 48×48 CSS px; không bị safe-area che | A | P0 [R] | NT1-36 |

### 5.11 UI – Không phần tử giả, UI chung

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-UI-01 | Không phần tử giả (D-07) | Quét DOM mọi màn hình (kể cả ẩn, disabled) và bấm mọi phần tử | Không có phần tử nào cho đánh thường, kỹ năng, túi đồ, nhiệm vụ, cửa hàng, đệ tử, bạn bè, bang hội, tổ đội, giao dịch; mọi phần tử bấm được gây hành động thật, kể cả nút giới tính "Nam"/"Nữ" (D-40) | A/M | P0 [R] | NT1-34 |
| TC-P1-UI-02 | Trạng thái lỗi | Tắt server khi ở màn đăng nhập; giả lập 500, 503 | Thông báo tiếng Việt rõ; 503 `SERVICE_UNAVAILABLE` hiện "Máy chủ đang bận, thử lại sau" và không đăng xuất | M | P1 [R] | — |
| TC-P1-UI-03 | Chữ | Rà mọi chữ hiển thị | Tiếng Việt nhất quán (`i18n/vi.ts`); không lorem ipsum, TODO | M | P2 | — |
| TC-P1-UI-04 | Back, forward, tải lại | Ở từng màn, kể cả trong game | Trạng thái hợp lý; tải lại trong game thì vào lại nhờ refresh token | M | P1 | — |
| TC-P1-UI-05 | Console sạch | Ghi console và network suốt luồng chính | Không lỗi chưa bắt, không 404 | A | P1 [R] | — |
| TC-P1-UI-06 | `__DW_DEBUG__` và `data-testid` | Ở dev đọc `window.__DW_DEBUG__`; tìm mọi `data-testid` của D-18 | Đủ `map`, `tick`, `self { eid, predicted, server, ackSeq, pendingInputs, corrections }`, `entities`, `fps`, `pingMs`, `connection`; chỉ đọc; đủ mọi testid ở D-18; bản build không có (BLD-03) | A | P0 [R] | NT1-40 |

### 5.12 SEC – Bảo mật REST và web

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-SEC-01 | SQL injection | Payload SQLi vào mọi trường; quét code `$queryRawUnsafe`, `$executeRawUnsafe`, nối chuỗi trong `$queryRaw` | Không 500, không lộ SQL; không có query thô nối chuỗi từ input | A | P0 [R] | NT1-46 |
| TC-P1-SEC-02 | CORS, CSRF, Origin socket | Gọi API có cookie từ `Origin` lạ; mở WebSocket `/socket.io` với `Origin` lạ | Ngoài `CORS_ORIGINS` → 403 `ORIGIN_FORBIDDEN`; WebSocket bị `allowRequest` từ chối | A | P0 [R] | NT1-10 |
| TC-P1-SEC-03 | Header | Đọc header phản hồi REST | `X-Content-Type-Options: nosniff`; không có `X-Powered-By` | A | P0 [R] | NT1-46 |
| TC-P1-SEC-04 | Không lộ thông tin nội bộ | Gây lỗi có chủ đích; đọc log server | Phản hồi không có stack, SQL, đường dẫn file; log redact đúng danh sách [PROTOCOL.md](../PROTOCOL.md) mục 11.6, không ghi nội dung chat | A/M | P0 [R] | NT1-46 |
| TC-P1-SEC-05 | JWT | Sửa `sub` giữ chữ ký; `alg: none`; HS512; đọc config | Bị từ chối; chỉ `HS256`; production thiếu secret thì không khởi động (SET-14) | A | P0 [R] | NT1-02, NT1-46 |
| TC-P1-SEC-06 | Kích thước body | JSON 16 KB + 1 byte, 1 MB, JSON hỏng | 413 `PAYLOAD_TOO_LARGE`; 400 `INVALID_JSON`; server không treo | A | P0 [R] | NT1-46 |
| TC-P1-SEC-07 | Secret | Quét repo, lịch sử git (chỉ đọc), bundle client tìm giá trị `JWT_ACCESS_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD` của môi trường đang test | Không có | A | P0 [R] | NT1-46 |
| TC-P1-SEC-08 | Lỗ hổng dependency | `pnpm audit --prod` | Ghi high/critical; critical khai thác được là Major | A | P1 [R] | — |
| TC-P1-SEC-09 | Cổng dịch vụ Docker | Đọc `docker-compose.yml` | Khuyến nghị bind `127.0.0.1`; mật khẩu mặc định chỉ cho dev | M | P2 | — |

### 5.13 AC – Chống gian lận realtime (socket)

Tham số D-35 dùng trong mục này: bucket `INPUT_BUCKET_CAPACITY` = 60, nạp `INPUT_MAX_PER_SEC` = 30/s; hàng đợi `INPUT_QUEUE_MAX` = 20; `MAX_INPUTS_PER_TICK` = 3; ngân sách `INPUT_BUDGET_START` = 5, `INPUT_BUDGET_MAX` = 25; `INPUT_STALL_MAX_TICKS` = 10; `INPUT_OVER_BUDGET_GRACE_MS` = 2000; `INPUT_OVER_BUDGET_GAP_MS` = 1000. Vi phạm `RATE_LIMITED` và `INPUT_OVER_BUDGET` của cùng một event tính tối đa 1 lần/1000 ms; `error` tối đa 1 lần mỗi mã mỗi giây; 10 vi phạm trong 10 s → `kicked PROTOCOL_VIOLATION`. Một bước chạy = 220 × 0,05 = 11 px.

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-AC-01 | Không có cách gửi state | `move:input` dạng `[seq, buttons, x, y]`; bật bit `UP`/`DOWN`/`ATTACK` trong `buttons`; tìm mọi event C→S ngoài 4 event GĐ1 | Tuple ≥ 3 phần tử → `INVALID_PAYLOAD`; bit ngoài `BUTTONS_PHASE1_MASK` = 15 bị bỏ, không có tác dụng; event lạ → `UNKNOWN_EVENT`; snapshot và DB không đổi | A | P0 [R] | NT1-28 |
| TC-P1-AC-02 | Sai kiểu dữ liệu | `seq`: 0, âm, số thực, chuỗi, `4294967296`; `buttons`: 128, âm, chuỗi; payload là `null`, object, mảng rỗng | `error INVALID_PAYLOAD` (≤ 1 lần/s mỗi mã), mỗi lần tính vi phạm; 10 lần → `kicked PROTOCOL_VIOLATION` + audit `session.kick`; log `protocol_violation { code, socketId, accountId, characterId, event }`; người khác không bị ảnh hưởng | A | P0 [R] | NT1-28 |
| TC-P1-AC-03 | Event lạ, prototype, nhị phân | Event `teleport`, `__proto__`; object `chat:send` có khoá `__proto__`, `constructor`; binary attachment | `UNKNOWN_EVENT` / `INVALID_PAYLOAD` + vi phạm; server không crash, hành vi sau đó bình thường | A | P0 [R] | NT1-28 |
| TC-P1-AC-04 | Message quá 1 KB | Gửi `chat:send` 1025 byte qua websocket và qua polling; lặp kết nối lại rồi gửi quá cỡ | WebSocket đóng mã 1009 (polling 413), log `PAYLOAD_TOO_LARGE`, entity `LINKDEAD` như mất mạng; vòng lặp bị chặn ở 10 lần kết nối/phút/tài khoản (`connect_error RATE_LIMITED`); CPU/RAM server ổn định | A | P0 [R] | NT1-28, NT1-29 |
| TC-P1-AC-05 | Lớp 1 – token bucket (D-35) | 1) Ngưỡng mặc định: gửi 1000 `move:input`/s trong 10 s<br>2) Im lặng 2 s rồi gửi dồn 60 input một lúc<br>3) Đo tick của client khác trong lúc flood | (1) khoảng 60 input đầu qua, sau đó trung bình 30/s; phần thừa → `error RATE_LIMITED`; bị `kicked PROTOCOL_VIOLATION` trước 10 s (khoảng giây 5–6, vì trần 1 vi phạm/1000 ms tính riêng cho `RATE_LIMITED` và `INPUT_OVER_BUDGET`); (2) cả 60 input qua bucket, không `RATE_LIMITED` (đợt dồn sau nghẽn mạng hợp lệ); (3) tick p99 ≤ 25 ms | A | P0 [R] | NT1-28 |
| TC-P1-AC-06 | Lớp 2 – speedhack (D-35) | Ở `windy_meadow` (4480 px), xuất phát sát biên trái, giữ RIGHT:<br>1) Chế độ I `VIOLATION_KICK_COUNT=1000`: 1000 input/s trong 10 s<br>2) Ngưỡng mặc định: client gửi nhanh 1,5 lần (30 input/s đều)<br>3) 20 input/s đều (bình thường) | (1) quãng đường ngang ≤ 220 × 10 × 1,05 = 2310 px (giới hạn lý thuyết (200 + 5) × 11 = 2255 px); (2) không `RATE_LIMITED`, tốc độ vẫn 220 px/s, `error INPUT_OVER_BUDGET` đầu tiên khoảng giây 2,5, bị kick khoảng giây 11–12; (3) không vi phạm nào, `inputQueueDepthP95` ≤ 1. Đo bằng vị trí trong snapshot, không đếm quãng đường bị tường chặn | A | P0 [R] | NT1-28 |
| TC-P1-AC-07 | Sequence number giả | Seq giảm, trùng, nhảy +1e9; rồi seq hợp lệ lớn hơn | Cũ/trùng → `SEQ_INVALID` + vi phạm, `lastAcceptedSeq` không đổi, input hợp lệ sau đó vẫn chạy; nhảy xa được chấp nhận (người gửi tự khoá seq nhỏ hơn); `ackSeq` trong snapshot = seq đã xử lý cuối | A | P0 [R] | NT1-28 |
| TC-P1-AC-08 | Phát lại input | Ghi rồi phát lại chuỗi input đã gửi | `SEQ_INVALID`, không thêm quãng đường | A | P0 [R] | NT1-28 |
| TC-P1-AC-09 | Thời gian từ client | `time:ping { clientTime }` với âm, `1e309`, chuỗi, rất lớn; ping 10 lần/s | Ngoài biên → `INVALID_PAYLOAD`; `clientTime` chỉ được trả lại, không ảnh hưởng mô phỏng; quá 1/s (burst 3) → `RATE_LIMITED`. `move:input` không có trường thời gian nào | A | P0 [R] | NT1-28 |
| TC-P1-AC-10 | Nhảy trên không | Gửi `JUMP` mỗi tick khi đang bay | Không nhảy đôi; chỉ buffer 2 tick trước khi chạm đất | A | P0 [R] | NT1-17, NT1-28 |
| TC-P1-AC-11 | Xuyên va chạm | Flood input đâm vào tường; tìm event đặt vị trí/teleport | Không xuyên; không có event nào cho client đặt toạ độ, map, room | A | P0 [R] | NT1-19 |
| TC-P1-AC-12 | Lạm dụng chuyển map/room | `map:ready` với `mapId`/`instanceId` khác `map:enter` gần nhất, với room khác; gửi `map:ready` 5 lần/s | Ack `MAP_MISMATCH`, không tính vi phạm, không vào room khác; quá 2/s → `RATE_LIMITED` | A | P0 [R] | NT1-19 |
| TC-P1-AC-13 | Trước `map:ready` (D-29) | Gửi `move:input`, `chat:send`, `time:ping` trước `map:ready` đầu tiên và trong `LOADING`; qua portal 10 lần liên tiếp bằng client thật | `move:input` bỏ lặng lẽ (không `error`, không vi phạm, không cập nhật `lastAcceptedSeq`); `chat:send` → `NOT_IN_GAME` + vi phạm; `time:ping`, `map:ready` luôn nhận; 10/10 lần không bị kick | A | P0 [R] | NT1-28 |
| TC-P1-AC-14 | Giới hạn kết nối (D-28) | 11 kết nối/phút một tài khoản; 61 kết nối/phút một IP (nhiều tài khoản bot) | `connect_error RATE_LIMITED` kèm `retryAfterMs`; server ổn định | A | P0 [R] | NT1-29 |
| TC-P1-AC-15 | Thu hồi phiên thì kick (D-30) | 1) Đăng xuất ở tab khác<br>2) Đặt lại mật khẩu<br>3) Dùng lại refresh token cũ<br>4) Để access token hết hạn tự nhiên (chế độ I TTL ngắn) | (1)–(3): socket của phiên nhận `kicked SESSION_REVOKED` ngay, nhân vật lưu + gỡ; kết nối lại bằng access token cũ → `AUTH_INVALID`; (4): socket vẫn sống, lần kết nối sau mới cần token mới | A | P0 [R] | NT1-11, NT1-29, NT1-50 |
| TC-P1-AC-16 | Sửa client qua console | Sửa vị trí/tốc độ entity của mình trong console | Chỉ màn hình mình lệch rồi bị kéo về; người khác thấy vị trí server | M | P1 | — |
| TC-P1-AC-17 | Chỉ trường công khai (D-32) | Đọc `entity:spawn`, `world:snapshot`, `chat:message` của người khác | Chỉ `eid` runtime (số, không phải UUID), tên, tộc, cấp, ngoại hình, vị trí, anim, flags; không email, `accountId`, `characterId` | A | P0 [R] | NT1-27 |
| TC-P1-AC-18 | Transport polling | Lặp MP-01, AC-02, AC-05 qua polling | Cùng xác thực, cùng giới hạn | A | P1 [R] | — |
| TC-P1-AC-19 | Đứng chờ tối đa 10 tick rồi rơi (D-35) | 1) Nhảy lên rồi ngừng gửi input<br>2) Ngừng gửi 400 ms rồi gửi bù 8 input một lúc<br>3) Ngừng gửi 1 s rồi gửi bù 20 input | (1) snapshot cho thấy nhân vật đứng yên giữa không trung đúng 10 tick (500 ms), từ tick 11 rơi (trọng lực, vận tốc ngang dừng); (2) server step bù tối đa 3 input/tick, vị trí cuối khớp dự đoán, `corrections` không tăng; (3) 10 bước trung tính đã chạy, phần vượt ngân sách bị bỏ nhưng vẫn ack, client bị kéo lùi (chấp nhận theo D-35) | A | P0 [R] | NT1-28 |
| TC-P1-AC-20 | Cờ `readyReceived` (D-36) | Script nhận `map:enter` nhưng không gửi `map:ready`: 1) quan sát 15 s<br>2) sau `MAP_READY_TIMEOUT_MS` = 15 000 ms gửi `move:input` và `chat:send`<br>3) cuối cùng gửi `map:ready` | (1) entity `LOADING` không được mô phỏng, đứng tại `spawn` với `vx = vy = 0`; (2) server tự kích hoạt: người khác nhận `entity:spawn`, entity chạy bước trung tính (không tốn ngân sách), `move:input` vẫn bị bỏ lặng lẽ, `chat:send` → `NOT_IN_GAME` + vi phạm; (3) ack `{ ok: true }`, input được xử lý với ngân sách bắt đầu từ 5 | A | P0 [R] | NT1-28 |
| TC-P1-AC-21 | Không tích ngân sách khi đứng yên (D-35) | Ngừng gửi input 5 s (vẫn kết nối), rồi gửi 3 input/tick trong 1 s | Số bước trong 1 s đó ≤ 20 tick + phần để dành (≤ 25 tổng); quãng đường thêm so với chạy thường ≤ 20 bước × 11 px | A | P0 [R] | NT1-28 |
| TC-P1-AC-22 | Tràn hàng đợi (D-35) | Bucket đầy, gửi dồn 40 input trong 1 tick | Hàng đợi giữ 20 input mới nhất, bỏ 20 cũ nhất: không `error`, không vi phạm, `ackSeq` vẫn tiến qua các input bị bỏ | A | P0 [R] | NT1-28 |

### 5.14 NET – Mất mạng, reconnect, health

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-NET-01 | Restart bình thường | A, B đang chơi; Ctrl+C thật vào console của server (như MP-14); bật lại sau 10 s | Mã thoát 0 và `shutdown.complete` (D-52); `kicked SERVER_SHUTDOWN` → `reconnect-overlay` → tự kết nối theo lịch D-55 ([PROTOCOL.md](../PROTOCOL.md) mục 1.4, A-386): lần thử ở mốc 1; 3; 5,5; 8 s sau lúc mất kết nối (mỗi mốc lệch thêm 0–0,5 s, hạn mở engine 3 s), sau đó mỗi 12–15 s kể từ lần hỏng trước; server bật lại sau 10 s thì vào lại ở lần thử đầu tiên sau khi server nghe (lần thử thứ 5, khoảng 20–25 s sau lúc mất kết nối) → `session:welcome { resumed: false }`, vị trí từ DB lệch ≤ 32 px, thấy lại nhau, không nhân đôi; 10/10. `pnpm dev` + Ctrl+C được coi như sập (A-299, D-52), không dùng cho ca này | A/M | P0 [R] | NT1-31 |
| TC-P1-NET-02 | Server sập | Như NET-01 nhưng `taskkill /F` | Client vào nhánh `transport close`, tự kết nối khi server lên; lệch ≤ 2200 px; 10/10 | A | P0 [R] | NT1-31 |
| TC-P1-NET-03 | Mất mạng trong grace | Đóng transport phía client, chặn tự nối lại 5 s rồi cho nối; lặp với 12 s | 5 s: `session:welcome { resumed: true }`, `map:enter { reason: 'resume' }`, vị trí bằng vị trí entity trên server ngay trước khi nối lại (không nạp DB), người khác thấy cờ `LINKDEAD` và nhân vật rơi xuống rồi đứng yên; 10/10. 12 s: entity bị gỡ, nối lại nạp từ DB | A | P0 [R] | NT1-30 |
| TC-P1-NET-04 | Mạng xấu | Trễ 200 ms, jitter 50 ms, cắt ngắn ngẫu nhiên | Vẫn chơi được; input mình phản hồi ngay; chỉnh vị trí có giới hạn | A/M | P1 [R] | — |
| TC-P1-NET-05 | Token hết hạn trong lúc mất kết nối | Chế độ I TTL ngắn; mất kết nối lâu hơn TTL | Hàm `auth` refresh trước khi kết nối (token còn < 30 s); `AUTH_EXPIRED` → refresh rồi kết nối; refresh 401 → màn Login; không lặp vô hạn | A | P0 [R] | NT1-29 |
| TC-P1-NET-06 | Redis hoặc Postgres dừng | Chế độ I: dừng Redis rồi Postgres khi server chạy; bật lại | `/health` 503 `{ status: 'degraded', redis: 'down' }` trong ≤ 5 s; REST cần Redis/DB → 503 `SERVICE_UNAVAILABLE`; handshake → `connect_error INTERNAL`; tự phục hồi khi dịch vụ lên | A | P0 [R] | NT1-39 |
| TC-P1-NET-07 | Nhiều client nối lại cùng lúc | 20 bot nối lại cùng lúc sau restart | Tất cả thành công (dưới 60/phút/IP) | A | P1 | — |
| TC-P1-NET-08 | Backoff | Tắt server 2 phút, đếm lần thử; gây `connect_error INTERNAL` | Lịch D-55 (A-386): mốc 1; 3; 5,5; 8 s (+0–0,5 s) rồi 12–15 s một lần, nên ≤ 8 lần thử trong mọi cửa sổ 60 s (khoảng 4 lần trong 8,5 s đầu, rồi 4–5 lần/phút); không tự chạm `RATE_LIMITED` của D-28 (10 lần/phút/tài khoản); `INTERNAL` 5 lần liên tiếp thì màn báo lỗi, nay khoảng 8–8,5 s sau lần kết nối đầu (trước D-55 là 15–20,5 s) | A | P1 | — |
| TC-P1-NET-09 | Health và metrics | `GET /health`; `GET /api/dev/metrics` khi bật và tắt cờ; đọc log | 200 `{ status: 'ok', db: 'up', redis: 'up', uptimeSec, version }`; metrics có tần số tick, p50/p95/p99, socket, room, entity theo room, byte gửi; log `metrics` mỗi 10 s; tắt cờ → 404 | A | P0 [R] | NT1-39 |
| TC-P1-NET-10 | Entity `LINKDEAD` rơi khỏi map hoặc chạm portal (D-39) | Chế độ I: nhân vật đang rơi xuống hố (nếu map có) hoặc đang rơi vào vùng portal thì cắt transport (entity `LINKDEAD`, chạy bước trung tính); nối lại trong grace | Rơi khỏi đáy: đặt lại ngay về spawn `default` của khu hiện tại (`vx = vy = 0`), vẫn `LINKDEAD`, không có `map:enter` cho tới khi nối lại (`map:enter { reason: 'resume' }` mang vị trí mới); chạm portal: không chuyển map, không đẩy lùi | A | P1 [R] | NT1-30 |
| TC-P1-NET-11 | Tắt êm khi còn bản chưa lưu (D-52) | Chế độ I: 1–2 người online, có thay đổi chưa lưu; dừng PostgreSQL của stack thử (`docker stop` container Postgres của QA); Ctrl+C thật vào console của server; đọc log và mã thoát; bật lại PostgreSQL rồi server | Server vẫn tắt trong 15 s, người chơi vẫn nhận `kicked SERVER_SHUTDOWN`; log mức error liệt kê từng nhân vật chưa lưu (`characterId`, map, x, y); mã thoát **1**. Đối chứng: cùng kịch bản với PostgreSQL chạy bình thường → mã thoát 0. Bật lại: vị trí của nhân vật chưa lưu là bản lưu gần nhất trước đó (lệch ≤ 1 chu kỳ lưu, D-02) | A | P0 [R] | NT1-31 |

### 5.15 PERF – Hiệu năng cơ bản

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-PERF-01 | 20 bot trên 1 map | `pnpm seed:bots`; `RL_LOGIN_PER_10MIN_PER_IP=1000`; `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600`; lấy mẫu CPU/RAM; chạy thêm `qa/load/bots.mjs` để đối chiếu | Tick 20 ± 1 Hz; p99 ≤ 25 ms; 0 bot bị ngắt; ghi CPU/RAM server | A | P0 [R] | NT1-38 |
| TC-P1-PERF-02 | Băng thông | Như PERF-01, đo byte vào/ra mỗi client | ≤ 20 KB/s xuống, ≤ 3 KB/s lên (A-34) | A | P0 [R] | NT1-38 |
| TC-P1-PERF-03 | Trình duyệt quan sát 20 bot | Chromium desktop, 5 phút | FPS ≥ 55; heap không tăng mãi | A | P0 [R] | NT1-38 |
| TC-P1-PERF-04 | Bot chuyển map liên tục | 20 bot chia 2 map, mỗi bot đổi map mỗi 10 s trong 5 phút | Không lỗi; không rò room/entity; bộ nhớ ổn định | A | P1 | — |
| TC-P1-PERF-05 | Tốc độ tải | Production build, tắt cache | Ghi thời gian tới màn đăng nhập và vào map, kích thước JS gzip | A | P2 | — |
| TC-P1-PERF-06 | Lưu định kỳ không làm khựng tick | Đo tick quanh lúc autosave khi 20 người online | Không tick nào > 50 ms do ghi DB | A | P0 [R] | NT1-31 |
| TC-P1-PERF-07 | Chạy lâu | 20 bot, 30 phút | Không crash; bộ nhớ ổn định | A | P2 | — |
| TC-P1-PERF-08 | Hàng đợi input bình thường | 1 client thật trên localhost 2 phút, đọc metrics | `inputQueueDepthP95` ≤ 1 (lớn hơn là lỗi, [PROTOCOL.md](../PROTOCOL.md) mục 7.2) | A | P1 [R] | NT1-28 |

### 5.16 IP – Bản quyền

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-IP-01 | Danh sách A | `qa/static/copyright-scan.mjs`: chuẩn hoá đúng LEGAL mục 2 (NFD, bỏ dấu, đ → d, không phân biệt hoa thường, bỏ `-`, `_`, `.` và mọi khoảng trắng kể cả xuống dòng, so chuỗi con); quét nội dung, file nhị phân (chuỗi in được), tên file, thông điệp commit; chỉ bỏ qua `docs/LEGAL.md`; đối chiếu `pnpm lint:copyright` | 0 kết quả; danh sách của QA khớp bảng LEGAL mục 2 | A | P0 [R] | NT1-44 |
| TC-P1-IP-02 | Danh sách B | Như trên, so theo ranh giới từ và tách camelCase | Chữ viết tắt trùng tên thư mục chỉ xuất hiện trong đúng đường dẫn repo `D:\...`; package `@dw/*`; không có trong tên DB, container, chữ hiển thị | A | P0 [R] | NT1-44 |
| TC-P1-IP-03 | Nguồn gốc asset | Đối chiếu mọi file asset với bảng đăng ký ở [ASSETS.md](../ASSETS.md); xem sprite bằng mắt | Mọi asset có dòng; GĐ1 placeholder sinh bằng code đăng ký đúng key atlas | A/M | P0 [R] | NT1-44 |
| TC-P1-IP-04 | Nhận diện | Tiêu đề trang, README, favicon, logo, manifest | "Dragon World"; hình ảnh nguyên bản | M | P0 [R] | NT1-44 |
| TC-P1-IP-05 | Tên chủng tộc | UI, enum, seed | UI: Nhân Tộc / Linh Tộc / Huyết Tộc; code: `HUMAN` / `SPIRIT` / `BLOOD` | A/M | P0 [R] | NT1-44 |
| TC-P1-IP-06 | Tên map và chữ trong map | Thuộc tính JSON Tiled, chữ hiển thị | Nguyên bản ("Làng Bình Minh", "Đồng Cỏ Gió"...) | A/M | P1 [R] | NT1-44 |
| TC-P1-IP-07 | Thiết kế phải tránh | Duyệt thiết kế 3 tộc, preset ngoại hình, biến hình, vật phẩm theo LEGAL mục 4 | Không thiết kế nào giống rõ rệt tác phẩm khác; trang phục Nhân Tộc không có màu cam ở màu chính lẫn đai/viền (`outfitColor` 0 xanh lam + đai nâu da, 1 xanh rêu + đai be, 2 lam chàm + đai nâu da); không tộc nào phối võ phục cam với áo lót, đai hay cổ tay xanh lam (D-41, LEGAL mục 4) | M | P0 [R] | NT1-44 |
| TC-P1-IP-08 | Danh sách cảnh báo C của QA | Đọc từng kết quả của danh sách C | Mọi kết quả được duyệt tay; trùng thật thì báo Major hoặc Blocker | A/M | P1 [R] | — |

### 5.17 REG – Hồi quy và tài liệu

| ID | Mô tả | Bước | Kết quả mong đợi | Loại | Ưu tiên | NT |
|---|---|---|---|---|---|---|
| TC-P1-REG-01 | Tài liệu nhất quán | `qa/static/doc-refs.mjs` (liên kết, mục/Phần, mã D/A/AR/Q/P1/NT1/NTC/R1/AS/G/TC); đọc chéo hằng số giữa PROTOCOL, ARCHITECTURE, DATABASE, ROADMAP, code | 0 liên kết hỏng, 0 mã không có định nghĩa; hằng số trong tài liệu khớp code | A/M | P0 [R] | NT1-47 |
| TC-P1-REG-02 | PROTOCOL khớp thực tế | So 4 event C→S, 12 event S→C, payload, mã lỗi với frame ghi được và `packages/shared/src/protocol` | Khớp; mọi event server nhận đều qua zod | A/M | P0 [R] | NT1-47 |
| TC-P1-REG-03 | (Từ GĐ2) bộ `[R]` | Chạy toàn bộ case `[R]` của GĐ1 | Như kết quả mong đợi gốc | A/M | P0 | NTC-03 |
| TC-P1-REG-04 | (Từ GĐ2) dữ liệu cũ | Giữ DB của phase trước, chạy migration mới | Tài khoản, nhân vật, vị trí cũ vẫn dùng được | A | P0 | NTC-01 |

**Tổng số case GĐ1:** 203 (SET 15, BLD 8, AUTH 21, CHAR 17, WLD 18, MP 21, CHAT 11, HUD 9, CTL 5, MOB 11, UI 6, SEC 9, AC 22, NET 10, PERF 8, IP 8, REG 4).

---

## 6. Ma trận NT1 → test case

| NT | Nội dung ngắn | Test case |
|---|---|---|
| NT1-01 | 4 lệnh trên clone sạch | SET-01, 03, 04, 05 |
| NT1-02 | Thiếu `.env`; production thiếu secret | SET-14, SEC-05 |
| NT1-03 | Chạy lại lần 2 | SET-09 |
| NT1-04 | typecheck, lint, build, max-lines, no any | BLD-01, 02, 03 |
| NT1-05 | test:unit không Docker, test:e2e, 3/3 | BLD-04, 05, 07, 08 |
| NT1-06 | Coverage | BLD-06 |
| NT1-07 | Đăng ký, validate, argon2id | AUTH-01..04 |
| NT1-08 | Khoá tạm | AUTH-07 |
| NT1-09 | Rate limit IP, không lộ tài khoản | AUTH-06, 08, 15 |
| NT1-10 | Cookie, ghi nhớ, xoay vòng, Origin | AUTH-05, 09, 10, 11, 12, 20, SEC-02 |
| NT1-11 | Quên mật khẩu, kick | AUTH-13, 14, 15, AC-15 |
| NT1-12 | Thông báo, bảo trì, điều khoản | AUTH-16, 17 |
| NT1-13 | Luật tên, tên cấm (D-42) | CHAR-03, 04, 14, 15, 17 |
| NT1-14 | Tối đa 3, xoá mềm, IDOR | CHAR-07, 08, 10, 11 |
| NT1-15 | Chỉ số tộc, giới tính (D-40), preview | CHAR-01, 02, 05, 06 |
| NT1-16 | 2 map hợp lệ | WLD-01 |
| NT1-17 | Vật lý | WLD-02, 03, 04, 12, BLD-06, AC-10 |
| NT1-18 | Camera, parallax, HUD ≤ 15% | WLD-06, 07, HUD-05 |
| NT1-19 | Portal | WLD-05, 08, 09, 14, 15, 16, 17, AC-11, 12 |
| NT1-20 | Tải asset theo map | WLD-10 |
| NT1-21 | Mini-map | HUD-07 |
| NT1-22 | Thấy nhau ≤ 1 s | MP-02, 08, 15 |
| NT1-23 | Mượt (D-01) | MP-03, 04, 16, WLD-11 |
| NT1-24 | Animation | MP-03 |
| NT1-25 | Đổi map, cách ly | MP-05, 06, 17 |
| NT1-26 | AOI | MP-07 |
| NT1-27 | Snapshot, trường công khai | MP-18, AC-17 |
| NT1-28 | Input, vi phạm, D-29/D-35/D-36 | AC-01..10, 13, 19..22, CHAT-11, WLD-13, PERF-08 |
| NT1-29 | Một socket, token, giới hạn kết nối | MP-10, AC-04, 14, 15, NET-05 |
| NT1-30 | Reconnect trong grace, gỡ ngay, `LINKDEAD` (D-39) | NET-03, NET-10, MP-09, MP-22 |
| NT1-31 | Khôi phục vị trí sau restart/sập | NET-01, 02, 11, MP-12, 14, CHAR-09, PERF-06 |
| NT1-32 | Chat | CHAT-01..06, 09 |
| NT1-33 | HUD, dev tool, bảng EXP | HUD-01, 02, 03, MP-21 |
| NT1-34 | Không phần tử giả | UI-01, HUD-08, MOB-08, WLD-18 |
| NT1-35 | Bàn phím | CTL-01, 02, 03, 05, CHAT-08, HUD-08 |
| NT1-36 | Cảm ứng | MOB-01..05, 11 |
| NT1-37 | ≥ 30 fps mobile giả lập, 30 người | MOB-10 |
| NT1-38 | Tải 20 bot | PERF-01, 02, 03 |
| NT1-39 | Health, metrics | NET-06, 09 |
| NT1-40 | `__DW_DEBUG__`, `data-testid` | UI-06, BLD-03 |
| NT1-41 | `pnpm seed:bots` | PERF-01 (bước seed), CHAR-17; kiểm thêm: chạy lại không trùng, thiếu `SEED_BOT_PASSWORD` thì thoát lỗi |
| NT1-42 | `.env.example`, env có hiệu lực | SET-12, CHAR-13, MP-07 |
| NT1-43 | Workspace `qa` | SET-15 |
| NT1-44 | Bản quyền | IP-01..07, BLD-02 |
| NT1-45 | LF trên `autocrlf=true` | SET-02 |
| NT1-46 | Bảo mật web | SEC-01, 03, 04, 05, 06, 07, AUTH-02, 18 |
| NT1-47 | README đúng, tài liệu khớp code | SET-01, 11, REG-01, 02, MP-19 |
| NT1-48 | Hai tài khoản cùng trình duyệt | MP-11 |
| NT1-49 | Từ chối handshake | MP-01, AC-18 |
| NT1-50 | Đăng xuất thu hồi phiên, kick | AUTH-11, AC-15 |
| NT1-51 | Vị trí sau khi người chơi thoát | MP-13, MP-22 |

Các case không gắn NT (cột NT là "—") vẫn tính vào kết luận theo mục 4.2. Ba mục từng thiếu NT ở `9e20adb` (handshake sai token, đăng xuất thu hồi phiên, lưu khi thoát) nay là NT1-49, NT1-50, NT1-51.

---

## 7. Script tự động trong `qa/`

### 7.1 Danh sách
Trạng thái: **có** = đã viết và chạy được; **dự kiến** = viết ở GĐ1.

```
qa/
├── .gitignore                 out/, .local/, node_modules/                                   có
├── README.md                  Cách chạy, biến môi trường QA_*, chế độ S/I/C                   dự kiến
├── package.json               Package workspace của QA (D-21); thêm khi Prompt duyệt mục 7.2   dự kiến
├── data/
│   ├── banned-words.json      Danh sách A/B (LEGAL) + cảnh báo C, mã hoá base64             có
│   └── payloads.json          XSS, SQLi, Unicode, chuỗi dài                                  dự kiến
├── static/
│   ├── copyright-scan.mjs     IP-01, IP-02, IP-08                                            có
│   ├── doc-refs.mjs           REG-01 (liên kết, mục/Phần, mã tham chiếu)                     có
│   ├── map-lint.mjs           WLD-01                                                         dự kiến
│   ├── env-audit.mjs          SET-12                                                         dự kiến
│   ├── code-audit.mjs         SEC-01, SEC-05, AUTH-18 (liệt kê route có guard), BLD-02        dự kiến
│   ├── bundle-scan.mjs        BLD-03, SEC-07, UI-06 (chuỗi `__DW_DEBUG__`, secret trong bundle) dự kiến
│   └── secrets-scan.mjs       SEC-07                                                         dự kiến
├── lib/
│   ├── config.mjs             URL, cổng, tên container, run ID (env QA_*)                    dự kiến
│   ├── http.mjs               fetch + cookie jar, đọc thuộc tính Set-Cookie                  dự kiến
│   ├── sio-raw.mjs            Client Engine.IO v4 / Socket.IO v5 tối giản, gửi frame sai được  dự kiến
│   ├── accounts.mjs           Tạo/đăng nhập tài khoản, nhân vật QA; dùng bot seed             dự kiến
│   ├── mailpit.mjs            Đọc mail, lấy link reset                                       dự kiến
│   ├── db-read.mjs            Truy vấn chỉ đọc qua docker exec psql                          dự kiến
│   ├── snapshot.mjs           Giải tuple `world:snapshot`, theo dõi vị trí theo tick          dự kiến
│   └── result.mjs             Ghi Đạt/Không đạt theo mã test case ra qa/out/<runid>/        dự kiến
├── smoke/
│   ├── clean-install.ps1      SET-01..05, 09, 14, BLD-01..04, 07, 08                          dự kiến
│   └── wait-health.mjs        Chờ `GET /health` = 200                                        dự kiến
├── api/
│   ├── auth-validation.mjs    AUTH-02, 03, 04, 21, SEC-06                                    dự kiến
│   ├── auth-session.mjs       AUTH-05, 09, 10, 11, 12, 20, SEC-02, SEC-03                     dự kiến
│   ├── auth-bruteforce.mjs    AUTH-06, 07, 08                                                dự kiến
│   ├── forgot-password.mjs    AUTH-13, 14, 15                                                dự kiến
│   ├── public-status.mjs      AUTH-16, 17                                                    dự kiến
│   ├── character-rules.mjs    CHAR-01, 03..08, 13..16                                        dự kiến
│   ├── authz-idor.mjs         CHAR-10, 11, AUTH-18, SEC-05                                   dự kiến
│   ├── dev-tools.mjs          HUD-02, HUD-03, MP-21                                          dự kiến
│   └── injection-fuzz.mjs     SEC-01, SEC-04, CHAR-14                                        dự kiến
├── socket/
│   ├── handshake-auth.mjs     MP-01, AC-14, AC-18                                            dự kiến
│   ├── malformed-input.mjs    AC-01, 02, 03, 04, 09                                          dự kiến
│   ├── input-bucket.mjs       AC-05 (flood, đợt dồn 60)                                      dự kiến
│   ├── input-budget.mjs       AC-06, 10, 11, 19, 21, 22                                      dự kiến
│   ├── seq-tamper.mjs         AC-07, 08                                                      dự kiến
│   ├── ready-gate.mjs         AC-12, 13, 20, CHAT-11                                         dự kiến
│   ├── portal-edge.mjs        WLD-09, 14, 15, 17                                             dự kiến
│   ├── room-aoi.mjs           MP-05..09, 17, 18, 19, AC-17                                   dự kiến
│   ├── chat-abuse.mjs         CHAT-01..04, 06, 07                                            dự kiến
│   ├── session-revoke.mjs     MP-10, AC-15, CHAR-12, MP-20                                   dự kiến
│   └── reconnect.mjs          NET-01, 02, 03, 05, 07, 08, MP-12, 13, 14                       dự kiến
├── load/
│   └── bots.mjs               PERF-01, 02, 04, 06, 07, 08 (đối chiếu với tools/load-bot)     dự kiến
├── tools/
│   ├── net-chaos.mjs          Proxy TCP: trễ, jitter, cắt (NET-04, MP-04)                    dự kiến
│   ├── proc-sampler.ps1       Lấy mẫu CPU/RAM tiến trình server                              dự kiến
│   └── run-suite.ps1          Chạy cả bộ, gom kết quả vào docs/qa/evidence/P1/<runid>/      dự kiến
└── e2e/
    ├── playwright.qa.config.ts
    ├── two-players.spec.ts    MP-02, 03, 05, 15, 16, CHAT-01, 05, 08, WLD-11                  dự kiến
    ├── auth-ui.spec.ts        AUTH-09, 12, 13, MP-11, UI-02, UI-04                            dự kiến
    ├── character-ui.spec.ts   CHAR-02, 08, 09, 10                                            dự kiến
    ├── world-ui.spec.ts       WLD-06, 07, 08, 10, 13, HUD-05, 07, 08                          dự kiến
    ├── reconnect-ui.spec.ts   NET-01, 03, 04, HUD-04                                         dự kiến
    ├── keyboard.spec.ts       CTL-01, 02, 03, 05, WLD-12                                     dự kiến
    ├── mobile-touch.spec.ts   MOB-01..05, 08, 10, 11 (đa chạm qua CDP)                        dự kiến
    ├── no-fake-elements.spec.ts UI-01, UI-05, UI-06                                          dự kiến
    └── perf-client.spec.ts    PERF-03, 05                                                    dự kiến
```

Cách chạy hai script đã có (không cần dependency, không cần server):

```powershell
node qa/static/copyright-scan.mjs --out qa/out/<runid>
```

```powershell
node qa/static/doc-refs.mjs --out qa/out/<runid>
```

### 7.2 Dependency cần Prompt duyệt
`qa/` là package workspace của QA (D-21), nhưng thêm dependency sẽ đổi `pnpm-lock.yaml` của cả repo (R1-08). QA chỉ thêm khi Prompt duyệt:

| Gói | Lý do | Nếu không duyệt |
|---|---|---|
| `socket.io-client@4.8.x` (cùng bản với dự án) | Kiểm tình huống hợp lệ bằng đúng client chính thức; Socket.IO 4 hỗ trợ `auth` là hàm | Chỉ dùng `sio-raw.mjs` tự viết |
| `@playwright/test@1.x` (cùng bản với dự án) | E2E hộp đen của QA | Không chạy được `qa/e2e`; chỉ test thủ công và chạy e2e của dự án |

---

## 8. Góp ý cho tài liệu

### 8.1 Trạng thái góp ý G-01..G-29 (bản 0.1)
Mọi góp ý của bản 0.1 đã được trưởng dự án trả lời trong [DECISIONS.md](../DECISIONS.md). QA đã đối chiếu từng quyết định với ROADMAP, PROTOCOL, ARCHITECTURE và DATABASE; chỗ còn lệch được ghi thành bug ở [PHASE-0-REPORT.md](PHASE-0-REPORT.md).

| Mã | Góp ý (tóm tắt) | Xử lý | Trạng thái |
|---|---|---|---|
| G-01 | Định nghĩa "mượt" đo được | D-01 → NT1-23 | Đóng |
| G-02 | Mọi thông số đọc từ env | D-17 (bảng đầy đủ [ARCHITECTURE.md](../ARCHITECTURE.md) mục 15.1) → NT1-42 | Đóng |
| G-03 | `window.__DW_DEBUG__`, `data-testid` | D-18 → NT1-40 | Đóng |
| G-04 | "Về đúng vị trí" sau restart/sập | D-02 → NT1-31 | Đóng |
| G-05 | Bước ngoài các lệnh khởi động | D-03, D-33 (`pnpm bootstrap`, 4 lệnh) → NT1-01..03 | Đóng |
| G-06 | `pnpm test` và Docker, DB test riêng | D-04 → NT1-05 | Đóng |
| G-07 | Ngưỡng input bất thường, mã lỗi | D-08, thay phần đếm input bằng D-35 → NT1-28 | Đóng |
| G-08 | Cách đổi chỉ số phía server ở dev | D-16 → NT1-33 | Đóng |
| G-09 | Thông báo bảo trì/sự kiện | D-14, D-31 → NT1-12 | Đóng |
| G-10 | "2 trình duyệt" và cookie dùng chung | D-06, D-27 → NT1-22, NT1-48 | Đóng |
| G-11 | Nút disabled "sắp ra mắt" | D-07, D-34 → NT1-34 | Đóng |
| G-12 | Bán kính AOI, map đủ rộng | D-09 → NT1-16, NT1-26 | Đóng |
| G-13 | TTL token, ghi nhớ, khoá tạm, rate limit, reset | D-12, D-13, D-43, D-44 → NT1-08..11, NT1-50 | Đóng |
| G-14 | `.gitattributes` | D-24 → NT1-45 | Đóng |
| G-15 | Nơi ghi danh sách từ cấm | D-22 (chỉ `docs/LEGAL.md`) → NT1-44 | Đóng |
| G-16 | Luật tên, xoá mềm, số nhân vật | D-15, D-42 → NT1-13..15 | Đóng |
| G-17 | Playwright từ `qa/` | D-21 (`qa` là package workspace) → NT1-43 | Đóng; dependency chờ duyệt (mục 7.2) |
| G-18 | Đăng nhập 2 nơi, timeout, token giữa phiên | D-10, D-26, D-28, D-29, D-30 → NT1-29, NT1-30 | Đóng |
| G-19 | Ngưỡng hiệu năng | D-05 → NT1-38 (thêm NT1-37 cho mobile) | Đóng |
| G-20 | Luật chat | D-11 → NT1-32 | Đóng |
| G-21 | Mobile: màn dọc, trình duyệt, toàn màn hình | Không có D riêng; MASTER_SPEC Phần 18, NT1-36 | Đóng |
| G-22 | `GET /health` | D-19 → NT1-39 | Đóng |
| G-23 | Metrics ở dev | D-19 → NT1-39 | Đóng |
| G-24 | Tick/ack trong snapshot, mã lỗi socket, log vi phạm | D-08, D-09 → NT1-27, NT1-28 | Đóng |
| G-25 | CORS cho `localhost` và `127.0.0.1` | D-06 | Đóng |
| G-26 | Chữ viết tắt trùng tên thư mục repo | D-23, LEGAL mục 3 → NT1-44 | Đóng |
| G-27 | Một nơi ghi nguồn asset | D-25 (chỉ ASSETS.md) → NT1-44 | Đóng |
| G-28 | Rate limit chặn bot cùng IP | D-17, D-20 (`pnpm seed:bots`, `RL_LOGIN_PER_10MIN_PER_IP=1000` khi chạy tải) → NT1-38, NT1-41 | Đóng |
| G-29 | Không có thiết bị thật, tải chỉ 20 client | Ghi nhận rủi ro (ASSUMPTIONS, ROADMAP R1-05); chuyển GĐ9 | Đóng (rủi ro còn lại) |

### 8.2 Vấn đề mới từ rà soát GĐ0
Mọi lỗi tài liệu tìm thấy ở vòng rà soát GĐ0 (commit `9e20adb`) được ghi theo mẫu bug, có mã `QA-P0-xx`, trong [PHASE-0-REPORT.md](PHASE-0-REPORT.md). Bản 0.3 đã cập nhật mọi case từng ghi "chờ QA-P0-xx" theo bản sửa ở `53ab0cb` và D-39..D-45.

### 8.3 Ghi chú kiểm thử cho GĐ1 (không phải lỗi tài liệu)
- **AOI theo trục dọc:** 2 map GĐ1 cao 640 px và 768 px, nhỏ hơn ngưỡng ra tầm 900 px, nên ngưỡng dy của NT1-26 chỉ kiểm được qua unit test `aoi-grid.spec.ts`; hộp đen chỉ kiểm theo dx (MP-07).
- **Nhánh `minLevel` của portal:** cả hai portal thật có `minLevel` = 1, nên QA chỉ đọc và chạy test integration `portal` với map fixture (WLD-16).
- **Đo tốc độ (AC-06):** chạy 10 s ở 220 px/s cần hơn 2200 px đường thẳng; spawn `default` của `dawn_village` có thể chạm tường biên trước khi hết thời gian, làm phép đo "quãng đường ≤ 2310 px" đúng một cách vô nghĩa. QA đo ở `windy_meadow`, xuất phát sát biên trái, và so vị trí theo từng tick.
- **Tạo nhiều tài khoản:** mặc định 5 lần đăng ký/giờ/IP. QA dùng bot seed (D-20) cho tải và chế độ I (nới `RL_REGISTER_PER_HOUR_PER_IP`) cho case cần nhiều tài khoản mới.
- **Tên nhân vật của bot seed:** seed ghi thẳng tên, bỏ qua kiểm tên cấm (D-42, chủ ý), nên tên bot không dùng làm dữ liệu kiểm luật tên; luật tên chỉ kiểm qua `POST /api/characters` (CHAR-03, CHAR-17).
- **IP khác nhau trên một máy:** khoá theo tài khoản (NT1-08) được kiểm bằng ba địa chỉ nguồn `127.0.0.1`, `[::1]` và IP LAN, vì GĐ1 không tin `X-Forwarded-For`.

### 8.4 Rủi ro QA đã biết (G-29)
Không có thiết bị iOS/Android thật (chỉ giả lập Chromium và WebKit của Playwright), không đo được mạng di động thật, kiểm tải chỉ ở mức 20–30 client trên cùng một máy (bot và server tranh CPU, R1-04). Chấp nhận ở GĐ1 theo [ASSUMPTIONS.md](../ASSUMPTIONS.md) A-37 và [ROADMAP.md](../ROADMAP.md) R1-05; kiểm thiết bị thật và tải lớn ở GĐ9.

---

## 9. Phụ lục: mẫu bug và mẫu báo cáo phase

### 9.1 Mẫu bug
```
### QA-P<phase>-<số> – <tiêu đề ngắn>
- Mức độ: Blocker | Major | Minor
- Test case / tiêu chí: TC-P<phase>-<NHÓM>-<số>, NT<n>-<số>
- Môi trường: commit <hash>, chế độ S/I/C, trình duyệt/viewport, run ID
- Tần suất: Luôn luôn | x/10 lần
- Bước tái hiện:
  1. ...
- Kết quả mong đợi: ...
- Kết quả thực tế: ...
- Bằng chứng: docs/qa/evidence/P<phase>/<runid>/<file> hoặc file:dòng
- Gợi ý nguyên nhân / cách sửa (nếu thấy): ...
- Trạng thái: Mở | Đã sửa chờ test | Đóng | Mở lại
```

### 9.2 Mẫu `docs/qa/PHASE-<n>-REPORT.md`
1. Dòng kết luận: `KẾT LUẬN P<n>: ĐẠT | ĐẠT CÓ NGOẠI LỆ | KHÔNG ĐẠT – x Blocker, y Major, z Minor`
2. Môi trường: commit, ngày, chế độ chạy, phiên bản công cụ, cổng, việc đã làm với Docker/DB/cổng (quy tắc 3.3)
3. Kết quả README và cài đặt
4. Typecheck, lint, build, test: lệnh, kết quả, số test, thời gian
5. Bảng tiêu chí NT: Đạt/Không đạt + bằng chứng + case liên quan
6. Bảng toàn bộ test case: ID, trạng thái, bug, bằng chứng
7. Danh sách bug theo mẫu 9.1, sắp theo mức độ
8. Kết quả quét bản quyền và tài liệu
9. Số đo hiệu năng
10. Rủi ro còn lại, case chưa chạy và lý do
11. Dọn dẹp: tiến trình đã tắt, dữ liệu QA đã xoá hay để lại

KẾT LUẬN SMOKE M2: KHÔNG ĐẠT – 0 Blocker, 2 Major, 2 Minor

# DRAGON WORLD – Smoke test GĐ1 mốc M2 (tài khoản + nhân vật)

| Mục | Giá trị |
|---|---|
| Người kiểm | Session QA |
| Người giao | Session Prompt |
| Ngày | 2026-11-30 (API, UI, ảnh), 2026-12-04 (bundle, quét, `pnpm test:e2e`, báo cáo) |
| Commit | `7726731` – P1-18..P1-23, P1-25, P1-36..P1-39 |
| Bản kiểm | Clone sạch `D:\dw-qa\m2`; không đọc, không chạy gì trong working tree `D:\nro` (trừ ghi file QA) |
| Trạng thái | Xong. Lượt test bị người dùng cho dừng ngày 2026-11-30 và chạy tiếp ngày 2026-12-04 trên cùng bản clone và stack `dwqa` |

**Tóm tắt:**
- Mọi tiêu chí M2 về chức năng đều đạt: auth, D-43, D-44, quên mật khẩu, bảo trì, nhân vật, D-42, seed bot, NT1-48, không phần tử giả, bundle không chứa secret.
- QA-P1-01..04 đã đóng.
- **KHÔNG ĐẠT** theo quy tắc TEST_PLAN mục 4.2 vì NT1-05 (`pnpm test:e2e` 3/3) không đạt, do 2 lỗi Major:
  - QA-P1-07: `SMTP_HOST` mặc định `localhost` không tới được Mailpit khi `localhost` phân giải ra `::1` trước; với cấu hình mặc định, test mail lỗi ở mọi lần chạy.
  - QA-P1-08: 1 test integration quên mật khẩu chập chờn, lỗi 1/3 lần.
- Khi đặt `SMTP_HOST=127.0.0.1`, có 2/3 lượt xanh hoàn toàn (132 integration + 48 Playwright trên Chromium, Firefox, WebKit), không thấy WebKit crash. |

## 1. Môi trường

| Thành phần | Giá trị |
|---|---|
| OS / Node / pnpm | Windows 11 / 22.13.0 / 9.15.9; Playwright 1.65.1 (Chromium 1255, Firefox 1572, WebKit 2388 có sẵn trong cache) |
| Stack QA | `COMPOSE_PROJECT_NAME=dwqa`, `DW_PG_HOST_PORT=15432`, `DW_REDIS_HOST_PORT=16379`, `DW_SMTP_HOST_PORT=11025`, `DW_MAILPIT_UI_HOST_PORT=18025`, rồi `docker compose up -d`. Không dùng file override |
| `.env` của bản clone | Sao từ `.env.example`, chỉ sửa: `PORT=13000`, `CLIENT_PORT=15173`, `CORS_ORIGINS` theo 15173, DB `localhost:15432`, `REDIS_URL` `16379/0`, `SMTP_PORT=11025`, `PUBLIC_APP_URL=http://localhost:15173`. `SEED_*_PASSWORD` để trống lúc đầu, sau đó QA điền giá trị test (để kiểm NT1-41) |
| Cách chạy server | Pha functional và UI: `pnpm dev` (cổng chỉ lấy từ `.env`), ngưỡng nới qua env tiến trình (`RL_*` cao, `LOGIN_LOCK_MIN=1`, `LOGIN_FAIL_WINDOW_MIN=1`, `RESET_TOKEN_TTL_MIN=1`; pha UI có `ACCESS_TOKEN_TTL_SEC=75`). Pha rate limit, bảo trì: `node dist/main.js` với `.env` mặc định (thêm `MAINTENANCE_MODE=true` ở pha bảo trì). Redis `/0` của QA được `FLUSHDB` giữa các pha |
| Container khác | Trước khi test: `dragonworld-*` của đội dev (Up, 5432/6379/1025/8025), `dna-erp-be-postgres-test-1`, `dna-copy`. QA không đụng. Sau khi dừng: stack `dwqa` ở trạng thái `stop`, volume giữ nguyên |
| Script QA mới | `qa/lib/http.mjs`, `qa/api/m2-api.mjs` (pha `functional`, `ratelimit`, `prepare`/`maintenance`/`after`), `qa/e2e/m2-ui.mjs` (UI, NT1-48, chụp xem trước) |

## 2. Retest QA-P1-01..04 (smoke M1)

| Mã | Kết quả | Bằng chứng tại `7726731` |
|---|---|---|
| QA-P1-01 cổng compose | **Đóng** | `docker-compose.yml` dòng 17, 30, 42–43 dùng `${DW_*_HOST_PORT:-…}`; `dwqa` chạy 15432/16379/11025/18025 chỉ bằng env, chạy song song stack đội dev |
| QA-P1-02 Vite đọc `.env` | **Đóng** | `vite.config.ts` đọc env tiến trình > `apps/server/.env` > mặc định; `resolveConfig` không đặt env: `server.port = 15173`, proxy `/api` → `http://localhost:13000`; `pnpm dev` chạy thật nghe 13000 và 15173, không mở 3000/5173 |
| QA-P1-03 thông báo bootstrap | **Đóng** | "Xong. Chạy pnpm dev để bật server (http://localhost:13000) và client (http://localhost:15173)." (`tools/bootstrap/dev-ports.mjs`) |
| QA-P1-04 `MAILPIT_URL` | **Đóng** | `apps/server/.env.example:80` (dạng comment), ARCHITECTURE mục 15.1–15.2 |

## 3. Lệnh và kết quả

| Bước | Kết quả |
|---|---|
| `pnpm install --frozen-lockfile` | Thành công, 108 s |
| `docker compose up -d` (env `DW_*`) | 3 container healthy |
| `pnpm bootstrap` (chỉ `.env`, không env tiến trình) | Giữ nguyên `.env`; 2 migration; seed điều khoản và 3 thông báo; cảnh báo bỏ qua admin vì `SEED_ADMIN_PASSWORD` trống (xem QA-P1-06); in đúng cổng 13000/15173; 95 s |
| `pnpm seed:bots` | Thiếu `SEED_BOT_PASSWORD` → thoát mã 1, "[seed:bots] Lỗi: Thiếu biến môi trường SEED_BOT_PASSWORD". Có mật khẩu → "tạo 20 tài khoản, … tạo 20 nhân vật"; chạy lại → "tạo 0 tài khoản, cập nhật 20, tạo 0 nhân vật"; DB: 20 tài khoản `bot001`…`bot020`, mỗi tài khoản đúng 1 nhân vật, có cả `MALE` và `FEMALE` |
| `node qa/api/m2-api.mjs --phase functional` | **116/116 đạt** |
| `node qa/api/m2-api.mjs --phase ratelimit` (ngưỡng mặc định) | **5/5 đạt** |
| `--phase prepare` → restart `MAINTENANCE_MODE=true` → `--phase maintenance` → restart → `--phase after` | **1/1, 4/4, 2/2 đạt** |
| `node qa/e2e/m2-ui.mjs --only ui` (Chromium) | Đạt hết (mục 4.3) |
| `node qa/e2e/m2-ui.mjs --only shots` | 78 ảnh xem trước (mục 5) |
| `pnpm --filter @dw/client build` + quét `dist` | Không chứa giá trị `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD` của `.env`, không có chuỗi `dev-only-…secret`, không có `__DW_DEBUG__`, không có sourcemap; biến env client duy nhất là `VITE_APP_VERSION` |
| `node qa/static/copyright-scan.mjs --repo <clone>` (587 file, gồm 82 PNG) | Danh sách A: 0; danh sách B ngoài đường dẫn repo: 0. Lần quét đầu bắt được 3 kết quả **trong script mới của QA** (`qa/api/m2-api.mjs`: tên biến ghép với hậu tố thành chuỗi con cấm, đúng bẫy LEGAL mục 5); QA đã đổi tên và quét lại sạch |
| `node qa/static/doc-refs.mjs --repo <clone>` | 0 liên kết hỏng, 0 mã không định nghĩa (D-01..D-47, A 188 mã, NT1-01..51) |
| `pnpm test:e2e --workers=2` × 3, đợt A (env: `DATABASE_URL_TEST` cổng 15432, `REDIS_URL` `/1`, `MAILPIT_URL` cổng 18025; quên `SMTP_PORT`) | 3/3 lỗi ở Vitest integration: 6 test (`mail.int-spec`, 5 test `password-reset`), `ECONNREFUSED ::1:1025`. Đây là lỗi thiết lập của QA (test không nạp `.env`), nhưng cũng cho thấy QA-P1-07 |
| Như trên + `SMTP_HOST=localhost`, `SMTP_PORT=11025`, đợt B | 3/3 lỗi đúng 6 test đó: `ECONNREFUSED ::1:11025`. `dns.lookup('localhost')` trên máy trả `[::1, 127.0.0.1]`, Mailpit chỉ bind `127.0.0.1` → **QA-P1-07** |
| Như trên + `SMTP_HOST=127.0.0.1`, đợt C | Lần 1: Vitest 131/132 (1 lỗi `password-reset.int-spec.ts:177`, **QA-P1-08**), Playwright không chạy (script `&&`). Lần 2: 132/132 + Playwright **48 passed** (2,3 phút). Lần 3: 132/132 + **48 passed** (1,9 phút). Không có test flaky hay crash ở Playwright, kể cả WebKit. Thời gian mỗi lần 201 / 341 / 317 s |

## 4. Bảng tiêu chí M2

### 4.1 Tóm tắt

| NT | Nội dung | Kết quả | Ghi chú |
|---|---|---|---|
| NT1-05 | `pnpm test:e2e` 3/3 (Chromium/Firefox/WebKit) | **Không đạt** | Mặc định: 0/6 lần xanh (QA-P1-07). Có `SMTP_HOST=127.0.0.1`: 2/3 (QA-P1-08). Playwright: 2/2 lượt chạy tới đều 48/48 |
| NT1-07 | Đăng ký, argon2id, validate, điều khoản, song song | **Đạt** | 4.2 |
| NT1-08 | Khoá tạm, gồm D-44 | **Đạt** | 4.2 |
| NT1-09 | Rate limit theo IP, `X-Forwarded-For` giả | **Đạt** | 4.2 |
| NT1-10 | Cookie, ghi nhớ, xoay vòng, D-43, Origin | **Đạt** | 4.2, 4.3 |
| NT1-11 | Quên mật khẩu qua Mailpit | **Đạt** (REST); vế kick socket thuộc M4 | 4.2 |
| NT1-12 | Thông báo, điều khoản, `MAINTENANCE_MODE` | **Đạt** | 4.2 |
| NT1-13 | Luật tên, D-42 hai lớp | **Đạt** | 4.2 |
| NT1-14 | Tối đa 3, song song, xoá mềm, IDOR | **Đạt** | 4.2 |
| NT1-15 | Chỉ số cấp 1, giới tính, appearance | **Đạt** (phần M2: HP/KI trong DB, validate); ATK/DEF/CRIT/DODGE qua `player:stats` và sprite trong game thuộc M3/M4 | 4.2 |
| NT1-34 | Không phần tử giả (màn auth, nhân vật) | **Đạt** | 4.3 |
| NT1-41 | `pnpm seed:bots` | **Đạt** | mục 3 |
| NT1-44 | Bản quyền | **Đạt** | mục 3, mục 5 |
| NT1-46 | Header, bundle không chứa secret, 413/400 | **Đạt** | mục 3, 4.2 |
| NT1-48 | Hai tài khoản cùng trình duyệt | **Đạt** | 4.3 |
| NT1-50 | Đăng xuất (phần REST) | **Đạt**; vế kick socket thuộc M4 | 4.2 |

### 4.2 Chi tiết API (`qa/api/m2-api.mjs`)

- **NT1-07:**
  - Đăng ký 201; hash `$argon2id$v=19$m=19456,t=2,p=1$…`; lưu `terms_version` = `1.0` và `terms_accepted_at`.
  - Username viết hoa, dài 3 hoặc 21 ký tự, có `'`, có XSS; email sai hoặc 255 ký tự; mật khẩu 7 hoặc 129 ký tự; `termsVersion` sai kiểu → 400 `VALIDATION_FAILED`.
  - Mật khẩu 10 KB bị chặn sau **6 ms**, tức là trước khi hash.
  - `acceptTerms` false hoặc thiếu → `TERMS_NOT_ACCEPTED`; `termsVersion` cũ → 409 `TERMS_OUTDATED`; thừa `role`/`gold` → 400.
  - Trùng email khác hoa thường → `EMAIL_TAKEN`, trùng username → `USERNAME_TAKEN`; 10 request song song cùng email → đúng 1 tài khoản (9 × 409).
- **NT1-08:**
  - 5 lần sai từ `127.0.0.1`, `[::1]` và IP LAN → lần 6 (mật khẩu đúng) trả 429 `TOO_MANY_ATTEMPTS`, `Retry-After: 60`.
  - **Đang bị khoá vẫn refresh được (D-44).**
  - Tài khoản không tồn tại cũng bị "khoá" y như thật; chuỗi 4 sai → 1 đúng → 4 sai không khoá; hết `LOGIN_LOCK_MIN` thì đăng nhập được.
- **NT1-09 (ngưỡng mặc định):**
  - Đăng ký 201 × 5, lần 6 → 429 `RATE_LIMITED`, `Retry-After: 3600`; thêm `X-Forwarded-For`/`X-Real-IP` giả vẫn 429; từ `[::1]` vẫn đăng ký được.
  - Login: 20 × 401 rồi 429. `GET /api/public/status`: 60 × 200 rồi 429.
  - Quên mật khẩu lần 4 cho cùng email trong giờ → 429.
- **NT1-10 / D-43:**
  - `AuthResponse` gồm `accessToken` và `account {id, username, email, role}`. Cookie `dw_rt=v1.…; Path=/api/auth; HttpOnly; SameSite=Strict`.
  - Ghi nhớ → `Max-Age=2592000`; không ghi nhớ → cookie phiên, `expires_at` = +12 giờ; sau refresh `Max-Age` = thời gian còn lại (2591999).
  - Định dạng `v1.{sid}.{gen}.{nonce}.{mac}`, 129 ký tự; refresh 3 lần → `gen` 0, 1, 2, 3.
  - Thiếu `Origin` hoặc `Origin: http://evil.test` → 403 `ORIGIN_FORBIDDEN`.
  - MAC sửa 1 ký tự, hoặc `gen` sửa → 401 `REFRESH_INVALID` **không thu hồi**: token thật refresh tiếp được.
  - Dùng lại token N−1 → 401, token mới nhất cũng 401, `revoke_reason = TOKEN_REUSE`, có audit `auth.refresh.reuse_detected`. Dùng lại token N−3 → thu hồi tương tự (mọi thế hệ).
  - 2 refresh song song cùng token → 200 và 401.
- **NT1-50 (REST):** đăng xuất → 204 kèm `dw_rt=; …; Max-Age=0`; refresh cũ 401 `REFRESH_INVALID`; access token cũ → 401 `AUTH_INVALID` ngay; đăng xuất lần 2 vẫn 204; phiên khác của cùng tài khoản vẫn refresh được.
- **NT1-11:**
  - `forgot-password` trả `{"ok":true}` giống hệt cho email có và không có tài khoản; mail tới Mailpit sau **318 ms** với link `http://localhost:15173/reset-password?token=<43 ký tự>`.
  - Token sửa 1 ký tự → 400 `RESET_TOKEN_INVALID`; đặt lại 200; mật khẩu mới vào được, cũ 401.
  - Token dùng lần 2 → 400; phiên cũ bị thu hồi; yêu cầu mới vô hiệu token cũ; token quá `RESET_TOKEN_TTL_MIN` → 400.
- **NT1-12:**
  - `GET /api/public/status` (`Cache-Control: no-store`) trả đúng 1 `MAINTENANCE` + 1 `EVENT` đang bật, không trả bản ghi đã tắt; `GET /api/public/terms` → `version` 1.0, `Cache-Control: public, max-age=300`.
  - Khi `MAINTENANCE_MODE=true`: đăng ký và đăng nhập `PLAYER` → 503 `MAINTENANCE`; `ADMIN` đăng nhập 200; refresh của `PLAYER` → 503, **không có `Set-Cookie`**; tắt bảo trì thì **chính cookie đó** refresh được.
  - Tài khoản `BANNED` → refresh 403 `ACCOUNT_BANNED`, không xoay; đăng nhập đúng mật khẩu → 403.
- **NT1-13 / D-42:**
  - → `NAME_INVALID`: tên 2 hoặc 17 ký tự, có khoảng trắng, `Qa-test!`, XSS, SQLi, chữ Cyrillic, `²`, `Ⅻ`, emoji, zero-width.
  - Tên thô > 64 ký tự → `VALIDATION_FAILED` (đã có `.max()`, QA-P0-58).
  - → `NAME_RESERVED` (lớp 1): `admin`, `Admin`, `G_M`, `Moderator`, `System`, `server`, `support`, `DragonWorld`, `npc`, `NULL`, `undefined`, `bot7`, `Bot_123`, `Àdmin`, `Ad_min`.
  - 8 tên chứa từ Danh sách A của LEGAL ở giữa → `NAME_RESERVED` (lớp 2).
  - `admin_vn…`, `myadmin…`, `Admin2…`, `Botanist…` → tạo được.
  - Tên tiếng Việt gửi dạng NFD có khoảng trắng hai đầu → lưu NFC đã trim; tạo lại dạng viết hoa → 409 `NAME_TAKEN`.
- **NT1-14:**
  - Nhân vật thứ 4 → 409 `CHARACTER_LIMIT`; 10 request song song khi có 2 → đúng 1 thành công, tổng 3; 10 request song song cùng tên từ 2 tài khoản → 1 thành công.
  - Danh sách sắp `createdAt` tăng dần, `maxCharacters: 3`.
  - Tài khoản khác xoá → 404 `CHARACTER_NOT_FOUND`, body giống id không tồn tại.
  - `confirmName` sai hoa thường → `CONFIRM_NAME_MISMATCH`; đúng (có khoảng trắng) → 204; tạo lại cùng tên ngay → 201.
- **NT1-15:**
  - HUMAN/MALE HP 200, KI 200; SPIRIT/FEMALE 180/280; BLOOD/MALE 170/180; cấp 1; `dawn_village`; `appearance.gender` lưu đúng.
  - Race lạ, `hairStyle` 4, `outfitColor` 3, thiếu `gender`, `gender: "male"`, thừa `hp`, thừa `mapId` → 400 `VALIDATION_FAILED`.
- **Bảo mật chung:**
  - JSON hỏng → 400 `INVALID_JSON`; body 17 KB → 413 `PAYLOAD_TOO_LARGE`.
  - Route cần auth khi không có Bearer, sai chữ ký hay `alg: none` → 401 `AUTH_INVALID`, không có stack.
  - SQLi ở login → 401; header `X-Content-Type-Options: nosniff`, không có `X-Powered-By`.

### 4.3 Chi tiết UI (`qa/e2e/m2-ui.mjs`, Chromium 1280×720)

| Kiểm tra | Kết quả |
|---|---|
| Màn Đăng nhập (7 phần tử tương tác), Đăng ký (8), Quên mật khẩu (3), Tạo nhân vật (19), Chọn nhân vật khi có 1 nhân vật (5: chọn, xoá, chơi, tạo, đăng xuất) | Không phần tử nào của đánh, kỹ năng, túi đồ, nhiệm vụ, cửa hàng, đệ tử, bạn bè, bang hội, tổ đội, giao dịch, "sắp ra mắt"; mọi phần tử đang hiện đều có `data-testid`. ("bạn bè" chỉ xuất hiện trong nội dung thông báo sự kiện, không phải phần tử UI) |
| Token trong storage sau đăng nhập | `localStorage` và `sessionStorage` rỗng |
| Console trên luồng đăng nhập → tạo → chọn | Không lỗi JS. Chỉ có dòng "Failed to load resource … 401" do lần refresh lúc khởi động khi chưa có phiên; đây là hành vi đã định |
| NT1-48 (2 tab, 1 context, `ACCESS_TOKEN_TTL_SEC=75`) | Cả 2 tab mở màn đăng nhập, tab 1 đăng nhập A, tab 2 đăng nhập B. Sau khoảng 57 s, tab 1 về màn đăng nhập với "Phiên đăng nhập đã thay đổi ở tab khác", **không** gọi `/api/auth/logout`; tab 2 vẫn đăng nhập. Nếu tab 2 mở sau khi tab 1 đã có cookie thì tab 2 tự vào phiên của A, đúng thiết kế |

## 5. Duyệt mỹ thuật và bản quyền (cho Q-04)

Ảnh nằm ở [screens/m2/](screens/m2/):
- 72 ảnh `{tộc}_{giới}_h{kiểu tóc}_c0_o{màu trang phục}.png`: 3 tộc × 2 giới × 4 kiểu tóc × 3 màu trang phục, màu tóc 0.
- 6 ảnh `human_male_h2_c{1..3}_o{0,1}.png`: preset Nhân Tộc từng bị nêu ở QA-P0-19, đổi màu tóc.
- 4 bảng tổng hợp `_sheet_human.png`, `_sheet_spirit.png`, `_sheet_blood.png`, `_sheet_human_male_h2_haircolors.png`.

| Tiêu chí | Nhận xét |
|---|---|
| D-41/D-47: không võ phục cam phối chi tiết xanh lam | **Đạt.** Lấy mẫu điểm ảnh: trang phục Nhân Tộc chỉ có `#3f6db0`/`#7a5233` (o0), `#3f7a4a`/`#d8c6a0` (o1), `#2f4a7a`/`#7a5233` (o2), đúng ASSETS mục 4.7; không tộc nào có võ phục cam |
| A-174: tóc Nhân Tộc, Linh Tộc không nhô quá 1 hàng trên đỉnh đầu, không chỏm dựng | **Đạt** ở cả 4 kiểu tóc và 2 giới; kiểu 2 "rối tự nhiên" rủ xuống trán, không chỏm nhọn |
| A-174: sừng Huyết Tộc ≤ 3 pixel art | **Đạt** (khoảng 3 pixel art, màu xương `#8c7f6d`) |
| LEGAL mục 4: chủng tộc da xanh lá có râu ăng-ten; tóc vàng dựng; đuôi; thiết bị đeo mắt | **Không thấy.** Linh Tộc da bạc oải hương, tóc trắng bạc dài phủ lưng, áo choàng xoè chữ A; Huyết Tộc da xám tro, mắt đỏ, vân đỏ, hai sừng ngắn |
| A-185: bóng đen Linh Tộc khác Nhân Tộc | **Đạt** bằng mắt: tóc dài phủ lưng và vạt áo xoè nhận ra ngay |
| Nhận xét 1 (không phải lỗi) | Da tối của Nhân Tộc là `#ce6338` (bão hoà cao). Ở cẳng tay (tay áo xắn) và cổ áo chữ V, nó đọc thành mảng **cam** trên nền áo lam. Không vi phạm D-41, vì đó là da chứ không phải vải, nhưng cặp lam–cam vẫn dễ gợi liên tưởng. Đề nghị giảm độ bão hoà da tối (ví dụ về tông nâu `#b07a55`) khi duyệt Q-04 |
| Nhận xét 2 (không phải lỗi) | Hai sừng Huyết Tộc ở 1× khá mảnh và thẳng đứng, nhìn nhanh có thể giống "ăng-ten". Nên làm cong rõ hơn hoặc gốc to hơn |
| Nhận xét 3 (không phải lỗi) | Nam và nữ Linh Tộc rất khó phân biệt trên preview, vì cả hai đều tóc dài và áo choàng. D-40 chỉ yêu cầu khác dáng và tỉ lệ; cân nhắc thêm khác biệt rõ hơn |

## 6. Bug

| Mã | Mức | Tóm tắt | Trạng thái |
|---|---|---|---|
| QA-P1-01..04 | — | Retest ở mục 2 | **Đóng** |
| QA-P1-07 | Major | `SMTP_HOST` mặc định `localhost` không tới được Mailpit (chỉ bind `127.0.0.1`) khi `localhost` phân giải ra `::1` trước: gửi mail lỗi, `pnpm test:e2e` lỗi | Mở |
| QA-P1-08 | Major | Test integration `password-reset.int-spec.ts:177` chập chờn (1/3 lỗi) | Mở |
| QA-P1-05 | Minor | Cổng server của Playwright e2e cố định 3001, không đổi được bằng env, trái ROADMAP R1-09 | Mở |
| QA-P1-06 | Minor | Seed khuyên "chạy pnpm bootstrap để sinh" mật khẩu admin, nhưng bootstrap không sinh khi `.env` đã có | Mở |

### QA-P1-07 – `SMTP_HOST=localhost` không tới được Mailpit khi `localhost` → `::1` (Major)
- **Test case / tiêu chí:** TC-P1-AUTH-13, TC-P1-BLD-04; NT1-05, NT1-11
- **Môi trường:** `7726731`, Windows 11, Node 22.13, Docker Desktop 29.1.3; Mailpit bind `127.0.0.1:${DW_SMTP_HOST_PORT}` (A-63)
- **Bước tái hiện:**
  1. `node -e "require('dns').lookup('localhost',{all:true},(e,a)=>console.log(a))"` → `[::1 (family 6), 127.0.0.1 (family 4)]`.
  2. Chạy `pnpm test:e2e` với `SMTP_HOST` mặc định (`localhost`, `env.schema.ts:137`, `.env.example`).
- **Kết quả mong đợi:** Gửi mail tới Mailpit được với cấu hình mặc định trên máy dev Windows; `test:e2e` xanh.
- **Kết quả thực tế:**
  - nodemailer nối thẳng địa chỉ đầu tiên `::1`, không thử IPv4, nên báo `connect ECONNREFUSED ::1:<cổng SMTP>`.
  - `mail.int-spec.ts` và 5 test `password-reset.int-spec.ts` lỗi ở **6/6 lần** (2 đợt × 3); Playwright không chạy tới.
  - Đặt `SMTP_HOST=127.0.0.1` thì 2 file đó pass 10/10.
  - Cùng nguyên nhân, luồng "quên mật khẩu" ở dev cũng sẽ không gửi được mail khi thứ tự phân giải như trên. Ngày 2026-11-30 server dev của QA vẫn gửi được, nên lỗi phụ thuộc trạng thái phân giải `localhost` của máy; Docker Desktop đã bị reset trong khoảng này.
- **Gợi ý:** Mặc định `SMTP_HOST=127.0.0.1`, giống lý do `vite.config.ts` dùng `host: '127.0.0.1'` (ARCHITECTURE mục 15.4); hoặc bind Mailpit cả `[::1]`; hoặc ép IPv4 khi tạo transport.
- **Trạng thái:** Mở

### QA-P1-08 – Test integration đặt lại mật khẩu chập chờn (Major)
- **Test case / tiêu chí:** TC-P1-BLD-04; NT1-05
- **Vị trí:** `apps/server/test/password-reset.int-spec.ts:175–177`, test "token dùng lại, sửa 1 ký tự, hết hạn, hoặc cũ hơn token mới nhất → 400 RESET_TOKEN_INVALID":

  ```ts
  const first = await requestToken(user, 1);
  const latest = await requestToken(user, 2);
  expect(latest).not.toBe(first);
  ```
- **Bước tái hiện:** `pnpm test:e2e --workers=2` 3 lần liên tiếp (đợt C, `SMTP_HOST=127.0.0.1`), máy tải CPU cao.
- **Kết quả mong đợi:** 3/3 pass (`retries: 0`, NT1-05).
- **Kết quả thực tế:** Lần 1 lỗi `expected 'lTgrxZCQ…' not to be 'lTgrxZCQ…'`: `requestToken(user, 2)` trả lại token của thư thứ nhất. Lần 2 và 3 pass. Nhiều khả năng là chạy đua khi đọc Mailpit: thư thứ 2 chưa được lập chỉ mục, hoặc test chọn thư theo thứ tự không chắc chắn.
- **Gợi ý:** Chọn thư theo `Created` mới nhất, hoặc chờ tới khi có thư mang token khác `first`; không dựa vào thứ tự danh sách của Mailpit.
- **Trạng thái:** Mở

### QA-P1-05 – Cổng server e2e cố định 3001 (Minor)
- **Vị trí:** `playwright.config.ts:14` `const SERVER_PORT = 3001;` (chỉ `CLIENT_PORT` đọc env); ROADMAP:344 (R1-09) ghi "Stack e2e dùng cổng 3001/5180 qua env".
- **Bước tái hiện:** Đọc `playwright.config.ts`; `webServer` server luôn chạy ở `PORT: String(SERVER_PORT)` với `reuseExistingServer: false`.
- **Kết quả mong đợi:** Đổi được cổng server e2e bằng env (như `CLIENT_PORT`), để hai lượt e2e (QA và đội dev) chạy song song trên một máy.
- **Kết quả thực tế:** Khi đội dev đang chạy e2e, lượt e2e của QA sẽ lỗi "port already in use" và phải chờ. Rủi ro nhỏ nhưng trái mô tả của R1-09.
- **Gợi ý:** `const SERVER_PORT = Number(process.env.E2E_SERVER_PORT ?? 3001)` hoặc tương tự, và ghi vào bảng env.
- **Trạng thái:** Mở

### QA-P1-06 – Gợi ý sai khi thiếu `SEED_ADMIN_PASSWORD` (Minor)
- **Vị trí:** `apps/server/prisma/seeds/admin.seed.ts:60` ("Cảnh báo: thiếu SEED_ADMIN_PASSWORD, bỏ qua tài khoản admin (chạy pnpm bootstrap để sinh).")
- **Bước tái hiện:** Tạo `apps/server/.env` từ `.env.example` trước (ví dụ để đổi cổng), rồi chạy `pnpm bootstrap`.
- **Kết quả mong đợi:** Bootstrap sinh mật khẩu còn trống, hoặc cảnh báo hướng dẫn đúng cách (tự điền `SEED_ADMIN_PASSWORD` rồi `pnpm db:seed`).
- **Kết quả thực tế:** Bootstrap in "Đã có apps/server/.env: giữ nguyên, không ghi đè", seed bỏ qua admin và khuyên chạy lại bootstrap, nhưng chạy lại cũng không sinh. Không có tài khoản admin, nên không kiểm được nhánh `ADMIN` khi bảo trì nếu không tự điền.
- **Trạng thái:** Mở

## 7. Dọn dẹp
- Không còn tiến trình QA nào; cổng 3001, 5180, 13000, 15173 trống.
- Stack `dwqa`: `docker compose stop`; container `dwqa-*` Exited, volume `dwqa_dw-pg-data`, `dwqa_dw-redis-data` giữ nguyên. Không đụng `dragonworld-*` (đội dev, đang Exited do Docker khởi động lại), `dna-erp-be-postgres-test-1`, `dna-copy`.
- Giữ bản clone `D:\dw-qa\m2` cùng log `D:\dw-qa\m2-*.log` và kết quả `D:\dw-qa\m2-*.json`.
- File QA mới, chưa commit: `docs/qa/P1-M2-SMOKE.md`, `docs/qa/screens/m2/` (78 ảnh + 4 bảng tổng hợp), `qa/lib/http.mjs`, `qa/api/m2-api.mjs`, `qa/e2e/m2-ui.mjs`.
- Ghi chú cho lần chạy sau: test không nạp `.env`, nên khi Mailpit chạy cổng khác phải đặt cả `SMTP_HOST`/`SMTP_PORT` lẫn `MAILPIT_URL` ở env tiến trình. ARCHITECTURE mục 15.2 mới nhắc `MAILPIT_URL`; nên bổ sung `SMTP_PORT` vào danh sách biến cần đặt khi chạy test với cổng khác.

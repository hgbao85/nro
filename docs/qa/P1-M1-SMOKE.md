KẾT LUẬN SMOKE M1: KHÔNG ĐẠT – 0 Blocker, 1 Major, 3 Minor

# DRAGON WORLD – Smoke test GĐ1 mốc M1 (nền móng, P1-01..P1-17)

| Mục | Giá trị |
|---|---|
| Người kiểm | Session QA |
| Người giao | Session Prompt |
| Ngày | 2026-11-27 |
| Commit | `d3e8111` (gồm `b086c0d` feat M1 và `d3e8111` fix seed); tài liệu ở `11cc046` (D-44..D-47) |
| Bản kiểm | Clone sạch `D:\dw-qa\m1` (ngoài `D:\nro`); không đọc, không chạy gì trong working tree `D:\nro`. **Chưa xoá được** (mục 7) |

**Tóm tắt:**
- Mọi bước demo M1 ở [ROADMAP.md](../ROADMAP.md) mục 5.1 đều đạt: clone sạch, 4 lệnh khởi động, `/health` 200 và 503 khi dừng Redis, `test:unit` xanh với test vật lý và validator 2 map, coverage physics 100%, `pnpm lint` (kèm quét bản quyền) xanh, `pnpm bootstrap` chạy đúng script của dự án (R1-01).
- Mọi tiêu chí NT1 nền móng áp dụng được ở M1 đều Đạt, trừ một vế của NT1-42.
- Kết luận **KHÔNG ĐẠT** theo quy tắc TEST_PLAN mục 4.2, vì còn 1 Major mở: QA-P1-02, đổi `PORT`/`CLIENT_PORT` trong `apps/server/.env` không có tác dụng với client dev. Nếu trưởng dự án chấp nhận để sửa ở M2 thì có thể ghi **ĐẠT CÓ NGOẠI LỆ**.

## 1. Môi trường

| Thành phần | Giá trị |
|---|---|
| OS / Node / pnpm | Windows 11 Home 10.0.26300 / 22.13.0 / 9.15.9 |
| Docker | Docker Desktop 29.1.3, Compose v2.40.3. Lượt đầu daemon tắt (dùng để kiểm các vế "Docker tắt"); lượt sau người dùng đã bật lại |
| Stack QA | `docker compose -p dwqa -f docker-compose.yml -f docker-compose.qa.yml`. File override chỉ nằm trong bản clone, dùng `ports: !override`: Postgres `127.0.0.1:15432`, Redis `16379`, Mailpit SMTP `11025` / UI `18025`. Container `dwqa-*`, volume `dwqa_dw-pg-data`, `dwqa_dw-redis-data`, network `dwqa_default` |
| `.env` của bản clone | `pnpm bootstrap` tự tạo từ `.env.example` (sinh 2 mật khẩu seed 32 ký tự); QA sửa sang cổng QA: `PORT=13000`, `CLIENT_PORT=15173`, `CORS_ORIGINS` theo 15173, DB `localhost:15432`, `REDIS_URL` `16379/0`, `SMTP_PORT=11025`, `PUBLIC_APP_URL` theo 15173. Khi chạy còn đặt cùng giá trị ở env tiến trình (do QA-P1-02), và `REDIS_URL=…/1`, `MAILPIT_URL=http://localhost:18025` cho `test:e2e` |
| Container trước khi test | `dragonworld-postgres-1`, `dragonworld-redis-1`, `dragonworld-mailpit-1` (đội dev, Exited); `dna-erp-be-postgres-test-1` (dự án khác, Up, cổng 5433); `dna-copy` (Exited, cổng 5434). QA không đụng container nào trong số này |
| Tiến trình khác | Một `vite` (cổng 5186, khởi động 22:19 qua `nohup`) không thuộc QA, QA để nguyên |

## 2. Lệnh đã chạy và kết quả

| Lệnh (trên bản clone) | Kết quả | Thời gian |
|---|---|---|
| `pnpm install --frozen-lockfile` | Thành công, 516 package, lockfile khớp, không cần build tools C++ | 61 s |
| `pnpm test:unit` (Docker **tắt thật**) | Pass: shared 25 file / 410 test (1 skip: script sinh lại golden run, chỉ chạy khi được yêu cầu); client 0 test; server 14 file / 70 test (1 skip); tools 10 file / 164 test | 73 s |
| `pnpm test:e2e` (Docker tắt thật) | Thoát mã 1 sau **25 s**: "prisma migrate deploy thất bại (Docker đã chạy chưa?)", `P1001: Can't reach database server` | 25 s |
| `pnpm bootstrap` (Docker tắt thật) | Tạo `.env`, chờ Postgres 60 s rồi thoát mã 1 với gợi ý bật Docker | 67 s |
| `pnpm typecheck` / `pnpm lint` / `pnpm build` | Cả ba thành công; lint 0 lỗi, 0 warning, `lint:copyright` "268 file, không có kết quả"; client `index.js` 224 KB (gzip 69,7 KB) | 37 / 13 / 18 s |
| `docker compose -p dwqa … up -d` | 3 container healthy sau khoảng 4 s; log Postgres chạy `01-create-test-db.sql` không lỗi, có DB `dragonworld_test` | 7 s |
| `pnpm bootstrap` lần 1 | Áp 2 migration (`20261127000000_p1_init`, `20261127000100_p1_constraints`); seed "Đã tạo tài khoản admin", "điều khoản, 3 thông báo"; `.env` giữ nguyên | 62 s |
| `docker compose … up -d` + `pnpm bootstrap` lần 2 | "Đã có apps/server/.env: giữ nguyên, không ghi đè", "No pending migrations", "Tài khoản admin đã có, không đổi"; số dòng trước = sau (`announcements` 3, `server_settings` 1, `ADMIN` 1, `accounts` 1); hash `.env` không đổi | 57 s |
| `pnpm dev` (PORT/CLIENT_PORT ở env tiến trình) | Server `GET /health` 200 `{"status":"ok","db":"up","redis":"up",…}` sau khoảng 44 s; client `http://localhost:15173` và `http://127.0.0.1:15173` đều 200, tiêu đề "Dragon World", màn khung "Đang tải…" (M1 chưa có màn đăng nhập, M2 mới có), console không lỗi; proxy `/api` tới 13000 đúng | — |
| `docker compose … stop redis` | `/health` 503 `{"status":"degraded","db":"up","redis":"down",…}` sau **0,53 s** kể từ khi lệnh stop xong; `start redis` → 200 sau 1,8 s; log server `redis.unavailable` (warn) rồi `redis.ready`, không crash | — |
| `docker compose … stop postgres` | `/health` 503 `db: "down"`; `start` → 200, tự phục hồi | — |
| Dừng `pnpm dev` (`taskkill /T` cây tiến trình) | Không còn tiến trình nghe 13000/15173 | 3 s |
| `pnpm test:e2e` × 3 liên tiếp (Docker chạy) | **3/3 pass**, mỗi lần 6 file / 25 test (config, database, health, http, mail, rate-limit); số dòng DB `dragonworld` trước = sau (`1 0 0 3 1 0 0`); Redis `/0` 0 key, test dùng `/1` | 114 / 144 / 132 s |
| `node qa/static/copyright-scan.mjs --repo <clone>` | Danh sách A: 0; danh sách B ngoài đường dẫn repo: 0; danh sách C: 16, đều là ghép chữ ngẫu nhiên | — |
| `node qa/static/doc-refs.mjs --repo <clone>` | 0 liên kết hỏng, 0 mã không định nghĩa (D-01..D-47, NT1-01..51) | — |
| `node qa/smoke/m1-physics-maps.mjs --repo <clone>` | **20/20 đạt** (mục 4) | — |
| `node apps/server/dist/main.js`, `NODE_ENV=production`, không secret | Thoát mã 1, log: "Thiếu hoặc sai biến: COOKIE_SECURE, CORS_ORIGINS, JWT_ACCESS_SECRET, MAIL_FROM, MIN_CLIENT_VERSION, PUBLIC_APP_URL, REFRESH_TOKEN_SECRET, SMTP_HOST, SMTP_PORT" | < 2 s |
| `node apps/server/dist/main.js`, dev, cwd không có `.env` | Khởi động bằng mặc định dev; khi DB/Redis tắt: `/health` 503 `db/redis: down` | — |

## 3. Bảng tiêu chí

| NT | Nội dung | Kết quả | Bằng chứng / ghi chú |
|---|---|---|---|
| NT1-01 | 4 lệnh trên clone sạch | **Đạt** (phạm vi M1) | Đủ 4 lệnh, không bước tay nào ngoài việc đổi cổng (bắt buộc vì máy dùng chung với stack đội dev). Vế "hiện màn đăng nhập" thuộc M2; M1 hiện màn khung đúng như README |
| NT1-02 | Thiếu `.env` vẫn chạy; production thiếu secret thoát ≠ 0 và log tên biến | **Đạt** | Mục 2 |
| NT1-03 | Chạy lại lần 2 | **Đạt** | Không lỗi; `.env` không đổi; số dòng seed không đổi |
| NT1-04 | typecheck, lint, build; file ≤ 400 dòng; không `any` | **Đạt** | ESLint có `dw/max-lines-hard` 400 (lỗi), `max-lines` 300 (cảnh báo), `no-explicit-any`, `ban-ts-comment`. QA đếm lại: không file nguồn nào > 300 dòng, không `any`, không `@ts-ignore` |
| NT1-05 | `test:unit` không cần Docker; `test:e2e` báo lỗi rõ ≤ 30 s khi Docker tắt; 3/3 pass; không đụng DB dev | **Đạt** (phạm vi M1) | Hai vế Docker tắt kiểm **trực tiếp**. 3/3 pass; DB `dragonworld` không đổi. Playwright và `playwright install` thuộc M5 (P1-52) |
| NT1-06 | Coverage `physics/**` ≥ 90% | **Đạt**; auth: N/A (M2) | Statements, Branches, Functions, Lines đều 100%; ngưỡng `lines: 90` làm fail lệnh |
| NT1-16 | Validate 2 map | **Đạt** | `validateMapSources` 0 lỗi; 120×20 (3840×640 px) và 140×24 (4480×768 px); spawn `default`; portal đúng |
| NT1-17 | Vật lý | **Đạt** | Mục 4; golden run nhiều trình duyệt thuộc M5 |
| NT1-39 | `/health` 200; dừng Redis → 503 ≤ 5 s | **Đạt** | 200 khi đủ dịch vụ; 503 sau 0,53 s; tự phục hồi. Metrics dev (`/api/dev/metrics`, log mỗi 10 s) chưa có ở M1: N/A |
| NT1-42 | `.env.example` đủ biến D-17, an toàn; đổi biến có hiệu lực | **Không đạt** (vế đổi cổng); nội dung **Đạt** | Đủ biến D-17, khớp 1-1 với schema zod; secret dạng `dev-only-…`, mật khẩu seed trống. Đổi `PORT`/`CLIENT_PORT` trong `.env` không có tác dụng với client: QA-P1-02. Vế `MAX_CHARACTERS_PER_ACCOUNT`/`AOI_RADIUS_X` thuộc M2/M4 |
| NT1-43 | Workspace có `qa`; đội dev không sửa `qa/`, `docs/qa/` | **Đạt** | `pnpm-workspace.yaml`; `git diff --stat 11cc046 d3e8111 -- qa docs/qa` rỗng |
| NT1-44 | Bản quyền, "Dragon World", `@dw/*` | **Đạt** | Mục 2; `<title>Dragon World</title>`; `@dw/shared`, `@dw/server`, `@dw/client` |
| NT1-45 | LF; `docker compose up -d` không lỗi CRLF | **Đạt** | `01-create-test-db.sql` là `i/lf w/lf` trên máy `autocrlf=true`; init chạy không lỗi |
| NT1-46 | Bảo mật web (phần áp dụng ở M1) | **Đạt** | Bundle không chứa secret của `.env` hay chuỗi `__DW_DEBUG__`; header `X-Content-Type-Options: nosniff`, không có `X-Powered-By`; JSON 20 KB → 413 `PAYLOAD_TOO_LARGE`; JSON hỏng → 400 `INVALID_JSON`; 404 không có stack |
| Thêm | `pnpm test:e2e` 3 lần liên tiếp | **Đạt** | Không có test chập chờn |
| Thêm | Dừng `pnpm dev` sạch (TC-P1-SET-08) | **Đạt** | Kill cây tiến trình: không còn ai giữ 13000/15173 |

## 4. Kết quả `qa/smoke/m1-physics-maps.mjs` (hộp đen trên `packages/shared/dist`)

| Kiểm tra | Kết quả |
|---|---|
| Đỉnh nhảy | 106,75 px (107 ± 2) |
| Giữ JUMP 4 s / bấm JUMP liên tục khi bay | Cất cánh đúng 1 lần / cao tối đa 106,75 px |
| Chạy / đi bộ trên đất | 220,00 / 110,00 px/s |
| Tường rắn, tường vô hình mép trái | Không xuyên |
| Rơi 900 px/s xuống sàn dày 1 tile | 64/64 độ cao xuất phát đứng đúng mặt sàn |
| Platform một chiều | Nhảy xuyên từ dưới lên, đứng trên mặt |
| Tất định | 2000 input cố định chạy 2 lần cho cùng hash |
| 2 map | 0 lỗi validate; kích thước, spawn, portal đúng |

## 5. Bug

| Mã | Mức | Tóm tắt | Trạng thái |
|---|---|---|---|
| QA-P1-01 | Minor | Cổng host trong `docker-compose.yml` hardcode, không đổi được bằng env | Mở (đã sửa trong M2 theo Code, kiểm ở smoke M2) |
| QA-P1-02 | Major | Vite không đọc `PORT`/`CLIENT_PORT` từ `apps/server/.env` | Mở |
| QA-P1-03 | Minor | `pnpm bootstrap` luôn in cổng 3000/5173 | Mở |
| QA-P1-04 | Minor | `MAILPIT_URL` của test integration không có trong tài liệu env | Mở |

### QA-P1-01 – Cổng host của Docker Compose không đổi được bằng env (Minor)
- **Test case / tiêu chí:** TC-P1-SET-10, chế độ I của TEST_PLAN mục 3.3; D-17
- **Môi trường:** `d3e8111`, bản clone sạch
- **Bước tái hiện:** Đọc `docker-compose.yml` dòng 14, 27, 39–40: `'127.0.0.1:5432:5432'`, `'127.0.0.1:6379:6379'`, `'127.0.0.1:1025:1025'`, `'127.0.0.1:8025:8025'`.
- **Kết quả mong đợi:** Đổi được cổng host bằng biến môi trường để chạy song song hai stack hoặc tránh xung đột cổng (tinh thần D-17).
- **Kết quả thực tế:** Phải tự viết file override với `ports: !override`; `-p dwqa` chỉ tách được project, container, volume.
- **Ghi chú:** Theo Code, M2 thêm `DW_PG_HOST_PORT`, `DW_REDIS_HOST_PORT`, `DW_SMTP_HOST_PORT`, `DW_MAILPIT_UI_HOST_PORT` (sửa A-139).
- **Trạng thái:** Mở (đã sửa trong M2 theo Code, chờ kiểm)

### QA-P1-02 – Đổi `PORT`/`CLIENT_PORT` trong `apps/server/.env` không có tác dụng với client dev (Major)
- **Test case / tiêu chí:** TC-P1-SET-12, chế độ I; NT1-42; D-17
- **Môi trường:** `d3e8111`, bản clone sạch
- **Bước tái hiện:**
  1. Đặt `PORT=13000`, `CLIENT_PORT=15173` trong `apps/server/.env`. ARCHITECTURE:1068, bảng "Biến môi trường server (`apps/server/.env`…)", ghi `CLIENT_PORT` "đọc bởi `apps/client/vite.config.ts`".
  2. Trong `apps/client`, không đặt hai biến này ở shell, resolve cấu hình Vite: `resolveConfig({ configFile: 'vite.config.ts', mode: 'development' }, 'serve')`.
- **Kết quả mong đợi:** `server.port` = 15173; proxy `/api` → `http://localhost:13000`.
- **Kết quả thực tế:** `server.port = 5173`, `strictPort = true`, proxy `/api` → `http://localhost:3000`. Nguyên nhân: `vite.config.ts` dòng 6 và 24 chỉ đọc `process.env`, script `dev` (`vite`) không nạp `apps/server/.env`. Hậu quả: bản checkout đổi cổng sẽ mở client trên 5173 (đụng cổng của stack khác, hoặc không khởi động được vì `strictPort`) và gửi `/api` tới server ở 3000, tức có thể gọi nhầm server của người khác. QA phải đặt hai biến ở env tiến trình để chạy stack riêng.
- **Gợi ý:** Trong `vite.config.ts`, nạp `apps/server/.env` nếu có (ví dụ `process.loadEnvFile`, không ghi đè env tiến trình) trước khi đọc `PORT`/`CLIENT_PORT`; hoặc ghi rõ trong bảng env và README rằng hai biến này phải đặt ở env tiến trình.
- **Trạng thái:** Mở

### QA-P1-03 – Thông báo cuối của `pnpm bootstrap` luôn ghi cổng 3000/5173 (Minor)
- **Vị trí:** `tools/bootstrap/run-bootstrap.mjs` ("Xong. Chạy pnpm dev để bật server (http://localhost:3000) và client (http://localhost:5173).")
- **Bằng chứng:** Cả hai lần chạy với `PORT=13000`, `CLIENT_PORT=15173` vẫn in 3000/5173.
- **Kết quả mong đợi:** In theo `PORT`/`CLIENT_PORT` đang dùng.
- **Trạng thái:** Mở

### QA-P1-04 – `MAILPIT_URL` không có trong tài liệu env (Minor)
- **Vị trí:** `apps/server/test/mail.int-spec.ts:10` (`process.env.MAILPIT_URL ?? 'http://localhost:8025'`); không có trong `apps/server/.env.example`, ARCHITECTURE mục 15.1, ROADMAP.
- **Kết quả mong đợi:** Mọi biến môi trường test đọc được liệt kê (D-17, ARCHITECTURE mục 15), để chạy test với cổng khác mà không phải đọc code.
- **Trạng thái:** Mở

## 6. Ghi chú, rủi ro còn lại
- Nhắc lại từ TEST_PLAN: server nghe mọi giao diện (`listen(PORT)` không truyền host, ARCHITECTURE mục 15.4), nên ở dev máy khác trong LAN truy cập được cổng 13000/3000. Đây là chủ ý theo tài liệu, không ghi bug.
- Prisma cảnh báo `package.json#prisma` sẽ bị bỏ ở Prisma 7; dự án ghim Prisma 6 nên chưa ảnh hưởng.
- Chưa kiểm thật vế NT1-01 với đúng cổng mặc định (máy dùng chung với stack đội dev). Kiểm đầy đủ ở báo cáo GĐ1 sau M5, khi được dùng máy riêng hoặc khi đội dev tạm dừng.

## 7. Dọn dẹp
- `docker compose -p dwqa -f docker-compose.yml -f docker-compose.qa.yml down -v`: chỉ gỡ 3 container `dwqa-*`, network `dwqa_default`, volume `dwqa_dw-pg-data`, `dwqa_dw-redis-data` của QA.
- **Chưa xoá được bản clone `D:\dw-qa`** (gồm `m1` có `node_modules` và log tạm): lệnh xoá bị kiểm tra an toàn của công cụ chặn, vì là thư mục cấp gốc ổ đĩa. QA không tìm cách lách. Người dùng cần tự xoá thư mục `D:\dw-qa`. Không còn container, cổng hay tiến trình nào của QA dùng nó.
- `docker ps -a` và `docker volume ls` sau khi dọn: cùng tập container và volume như trước khi test. Container `dragonworld-*` của đội dev được đội dev bật lại trong lúc QA test (Up, cổng 5432/6379/1025/8025) và chạy song song stack `dwqa` không xung đột. `dna-*` không đổi. Không còn network `dwqa_default`; các cổng 13000, 15173, 15432, 16379, 11025, 18025 đều trống.
- Script QA mới: `qa/smoke/m1-physics-maps.mjs` (trong `D:\nro\qa`, chờ Prompt commit).

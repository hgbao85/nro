# Dragon World

MMORPG 2D side-scrolling nguyên bản chạy trên trình duyệt (PC và điện thoại).
Kiến trúc client–server, server authoritative. Stack: React + Vite + Phaser 3, NestJS + Socket.IO, PostgreSQL + Prisma, Redis.

## Trạng thái

**Giai đoạn 1 (GĐ1): mốc M1 (nền móng), M2 (tài khoản, nhân vật), M3 (world một người) và M4 (multiplayer) đã xong; M5 (hoàn thiện + test) đã xong; QA nghiệm thu lại sau vòng sửa đạt 51/51 (26/12/2026), chờ trưởng dự án duyệt GĐ1 ([báo cáo của đội dev](docs/reports/PHASE-1-DEV-REPORT.md) mục 12).** Chạy 4 lệnh khởi động bên dưới rồi mở http://localhost:5173: đăng ký, đăng nhập (có ghi nhớ), quên và đặt lại mật khẩu (thư xem ở Mailpit http://localhost:8025), tạo tối đa 3 nhân vật thuộc 3 tộc, vào game: chạy, đi bộ, nhảy bằng bàn phím hoặc joystick ảo trên điện thoại xoay ngang, qua cổng sang map khác, thấy người chơi khác di chuyển mượt, chat bản đồ, cửa sổ Cài đặt, tự kết nối lại khi rớt mạng. Phạm vi và tiêu chí nghiệm thu: [docs/ROADMAP.md](docs/ROADMAP.md) mục 3.1.

## Hướng dẫn chạy GĐ1

Mọi lệnh dưới đây chạy trong PowerShell, ở thư mục gốc của repo (Windows 11 là máy dev chuẩn).

### 1. Điều kiện tiên quyết

- Node.js ≥ 22.12 (file `.nvmrc` ghi `22`).
- pnpm 9.15: `corepack enable` (Corepack có sẵn trong Node 22; có thể cần PowerShell quyền Administrator) hoặc cài pnpm 9.15 riêng; `pnpm --version` trong thư mục repo phải in `9.15.x`.
- Docker Desktop đang chạy (Postgres, Redis, Mailpit chạy trong container).
- Git. Trên Windows nên clone vào thư mục có đường dẫn ngắn.
- Các cổng phải trống trên máy:

| Cổng | Dùng cho |
|---|---|
| 3000 | Server NestJS (REST + Socket.IO) khi `pnpm dev` |
| 5173 | Client Vite khi `pnpm dev` |
| 5432 | PostgreSQL 16 (container, chỉ nghe `127.0.0.1`) |
| 6379 | Redis 7 (container, chỉ nghe `127.0.0.1`) |
| 1025 | Mailpit SMTP (container) |
| 8025 | Mailpit giao diện web (container) |
| 3001, 5180 | Server và client mà Playwright tự bật khi chạy `pnpm test:e2e`, `pnpm test:perf` |

### 2. Khởi động lần đầu (đúng 4 lệnh, đúng thứ tự, [D-03, D-33](docs/DECISIONS.md))

```powershell
docker compose up -d
```

```powershell
pnpm install
```

```powershell
pnpm bootstrap
```

```powershell
pnpm dev
```

- `docker compose up -d` bật `postgres:16-alpine` (DB `dragonworld` và `dragonworld_test`), `redis:7-alpine`, `axllent/mailpit`. Kiểm bằng `docker compose ps`: ba service ở trạng thái `healthy`.
- `pnpm bootstrap` tạo `apps/server/.env` từ `apps/server/.env.example` nếu chưa có (sinh ngẫu nhiên `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD`), build `@dw/shared`, chờ PostgreSQL sẵn sàng (tối đa 60 s), chạy migration và seed. Chạy lại bao nhiêu lần cũng an toàn: `.env` đã có thì không bị ghi đè (chỉ điền hai khoá `SEED_*` khi đang trống), seed không nhân đôi dữ liệu.
- `pnpm dev` chạy song song `@dw/shared` (watch), server ở http://localhost:3000 và client ở http://localhost:5173. Mở http://localhost:5173: thấy màn đăng nhập "Dragon World" và thông báo bảo trì/sự kiện lấy từ seed. Dừng bằng Ctrl+C.

Những lần sau chỉ cần `docker compose up -d` (nếu container đã tắt) và `pnpm dev`.

### 3. Tài khoản dev

- **Người chơi:** tự đăng ký ở màn Đăng ký (username 4–20 ký tự `a-z`, `0-9`, `_`; mật khẩu 8–128 ký tự; phải chấp nhận điều khoản). Email không cần có thật vì mọi thư đi vào Mailpit. Mọi request qua Vite dev có cùng IP `127.0.0.1`, nên giới hạn đăng ký 5 lần/giờ/IP (`RL_REGISTER_PER_HOUR_PER_IP`) tính chung cho cả máy; cần nhiều hơn thì nâng biến này trong `apps/server/.env` rồi khởi động lại `pnpm dev`.
- **Quản trị `admin`** (role `ADMIN`, email `admin@dragonworld.local`): seed tạo khi có `SEED_ADMIN_PASSWORD`. Mật khẩu là giá trị của khoá `SEED_ADMIN_PASSWORD` trong `apps/server/.env` (do `pnpm bootstrap` sinh; xem trong file, không commit file này). Đổi giá trị rồi chạy `pnpm db:seed` thì mật khẩu admin đổi theo. Admin vẫn vào được khi bảo trì.
- **Bot `bot001`…`bot020`:** tạo bằng `pnpm seed:bots` (không nằm trong `pnpm bootstrap`). Mật khẩu chung là `SEED_BOT_PASSWORD` trong `apps/server/.env`; mỗi tài khoản có đúng 1 nhân vật `Bot001`…; số tài khoản theo `SEED_BOT_COUNT` (1–999, mặc định 20). Chạy lại không tạo trùng.
- **Tài khoản quan sát `loadobserver`:** `pnpm bots` tự tạo khi cần (mật khẩu cũng là `SEED_BOT_PASSWORD`), xem mục 9.

### 4. Chơi thử trên PC

1. Đăng ký, đăng nhập (ô "Ghi nhớ đăng nhập" giữ phiên khi đóng và mở lại trình duyệt).
2. Tạo nhân vật: chọn tộc (Nhân Tộc, Linh Tộc, Huyết Tộc), giới tính, kiểu tóc, màu tóc, màu trang phục; xem trước đổi ngay. Tối đa 3 nhân vật; xoá phải gõ lại đúng tên.
3. Vào game ở `dawn_village` (Làng Bình Minh). Phím: A/D hoặc ←/→ di chuyển, Space (hoặc W/↑) nhảy, giữ Shift để đi bộ, Enter mở/gửi chat, Esc đóng cửa sổ, C Thông tin nhân vật, M Bản đồ thế giới, O Cài đặt. Đang gõ chat thì nhân vật đứng yên.
4. Đi tới cổng ở mép phải để sang `windy_meadow` (Đồng Cỏ Gió); rơi xuống hố thì hồi sinh ở spawn của khu hiện tại.
5. Cài đặt (O): âm lượng nhạc và hiệu ứng (âm thanh chỉ phát sau thao tác đầu tiên), hiện tên, chế độ điều khiển (Tự động / Máy tính / Cảm ứng), Về chọn nhân vật, Đăng xuất.

### 5. Chơi thử trên điện thoại (màn hình ngang)

- **Giả lập trên PC (cách được kiểm ở GĐ1):** trong Chrome hoặc Edge, mở DevTools (F12), bật thanh thiết bị (Ctrl+Shift+M), chọn kích thước 740×360 hoặc một điện thoại rồi xoay ngang, tải lại trang. Thiết bị giả lập có cảm ứng nên chế độ điều khiển "Tự động" chuyển sang cảm ứng (có thể chọn thẳng "Cảm ứng" trong Cài đặt): joystick xuất hiện ở chỗ chạm trong nửa trái màn hình, nút nhảy ở góc dưới phải, nút menu ngay trên nút nhảy, nút chat bên trái nút nhảy. Gửi chat xong bàn phím ảo vẫn mở; chạm joystick hoặc nút nhảy thì hết gõ và điều khiển nhân vật ngay. Xoay dọc thì hiện lớp phủ "Xoay ngang thiết bị".
- **Điện thoại thật cùng mạng Wi-Fi (chưa thuộc phạm vi kiểm của GĐ1, chưa được kiểm tự động):** Vite dev chỉ nghe `127.0.0.1` ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) mục 15.4), nên điện thoại không mở được `http://<IP-LAN>:5173`. Muốn thử thì:
  1. Xem IP LAN của máy bằng `ipconfig` (dòng IPv4 Address, ví dụ `192.168.1.10`).
  2. Trong `apps/server/.env`, thêm origin mà điện thoại sẽ mở vào `CORS_ORIGINS`, giữ hai giá trị cũ, ví dụ `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://192.168.1.10:5174` (server kiểm `Origin` của Socket.IO và của các route dùng cookie), rồi khởi động lại `pnpm dev`.
  3. Khi `pnpm dev` đang chạy, mở thêm một Vite nghe mọi địa chỉ ở cổng khác, trong terminal thứ hai: `pnpm --filter @dw/client dev --host 0.0.0.0 --port 5174`. Windows hỏi tường lửa cho Node.js thì chỉ cho phép mạng riêng (Private).
  4. Trên điện thoại mở `http://192.168.1.10:5174` và xoay ngang.
  5. Xong thì dừng Vite thứ hai bằng Ctrl+C và bỏ origin LAN khỏi `CORS_ORIGINS`.

  Trang mở qua IP LAN bằng HTTP không phải "secure context", nên trình duyệt có thể tắt một số API (ví dụ Web Locks; client khi đó chỉ tuần tự hoá refresh trong từng tab). Thiết bị thật được kiểm ở GĐ9 (rủi ro G-29).

### 6. Thử 2 người chơi trên một máy ([D-06](docs/DECISIONS.md))

- Mở http://localhost:5173 và http://127.0.0.1:5173: hai origin là hai kho cookie độc lập, nên đăng nhập được hai tài khoản khác nhau cùng lúc. Cũng có thể dùng hai trình duyệt hoặc hai profile.
- Hai nhân vật cùng map và cùng khu thì thấy nhau (tên + cấp trên đầu), chat bản đồ với nhau; đi xa hơn 1200 px thì không còn thấy nhau.
- Hai tab cùng một origin mà đăng nhập hai tài khoản khác nhau thì tab bị đổi tài khoản tự đăng xuất (D-27). Đăng nhập cùng một tài khoản ở nơi khác thì phiên cũ nhận thông báo "đăng nhập nơi khác".

### 7. Mailpit và đặt lại mật khẩu

Ở màn đăng nhập chọn "Quên mật khẩu", nhập email đã đăng ký. Mở Mailpit http://localhost:8025, mở thư mới nhất và bấm link `http://localhost:5173/reset-password?token=…` (gốc URL theo `PUBLIC_APP_URL`). Token dùng một lần, hết hạn sau 30 phút; đặt lại thành công thì mọi phiên cũ của tài khoản bị thu hồi.

### 8. Test

| Lệnh | Nội dung | Cần Docker |
|---|---|---|
| `pnpm test:unit` | Vitest unit của mọi package và `tools/` | Không |
| `pnpm test:e2e` | Gate hành vi: Vitest integration của server (DB `dragonworld_test`, Redis DB 1) rồi Playwright `e2e/` trên Chromium, Firefox, WebKit. Lần đầu tự tải trình duyệt của Playwright (cần mạng); tự bật server :3001 và client :5180, không đụng dữ liệu dev | Có |
| `pnpm test:perf` | Đo hiệu năng E2E khi máy rảnh (Chromium bản đầy đủ dùng GPU, 1 worker, đúng ngưỡng của tài liệu); cuối lượt in bảng số đo và ghi `test-results/perf-summary.json` | Có |
| `pnpm test` | `test:unit` rồi `test:e2e` | Có |

- Không chạy Vitest (kể cả `pnpm test:unit`) cùng lúc với Playwright; không chạy hai lượt e2e cùng lúc trên cùng một bản checkout. Mỗi lượt Playwright xoá thư mục `test-results/` khi bắt đầu: chép báo cáo cần giữ trước.
- Chỉ phần Playwright, không cài trình duyệt: `pnpm test:playwright` (ba trình duyệt chạy cùng lúc, nhận bộ lọc file; một trình duyệt: thêm `--project=chromium`, `--project=firefox` hoặc `--project=webkit`). Gate `pnpm test:e2e` dùng `playwright.gate.config.ts`: Chromium và Firefox chạy song song trừ các test NT1-30 mất mạng, các test đó chạy riêng 1 worker trên Chromium rồi Firefox (project `chromium-net`, `firefox-net`, A-387), WebKit chạy sau cùng (A-383); muốn lượt cả bộ đúng như vậy thì thêm `--config playwright.gate.config.ts`.
- Máy không tải được trình duyệt của Playwright: chạy project `chromium` trên Edge hoặc Chrome đã cài: `$env:DW_E2E_CHANNEL='msedge'; pnpm test:playwright --project=chromium`.
- Ca "10/10 lần" (tuỳ chọn): `$env:DW_REPEAT='10'` trước `pnpm test:playwright` hoặc `pnpm test:e2e` (NT1-30 gồm cả `e2e/reconnect.spec.ts` và `e2e/network-cut.spec.ts`).
- NT1-30 cắt mạng thật với nhiều độ dài cắt (tuỳ chọn, không thuộc gate): `$env:DW_CUT_MATRIX='3000,5000,7000,9000'; pnpm test:playwright --project=chromium e2e/network-cut.spec.ts --grep "ma trận" --workers=1`. Kết quả mong đợi theo độ dài cắt ở [docs/PROTOCOL.md](docs/PROTOCOL.md) mục 1.4; xong thì `Remove-Item Env:DW_CUT_MATRIX`.
- Kiểm tra khác: `pnpm typecheck`, `pnpm lint` (kèm quét bản quyền `pnpm lint:copyright`), `pnpm build`, `pnpm format:check`.
- `pnpm scan:bundle`: build bản production của client rồi kiểm bundle không chứa `__DW_DEBUG__`, source map hay giá trị secret (`JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `SEED_ADMIN_PASSWORD`, `SEED_BOT_PASSWORD`; chỉ in tên biến, không in giá trị). Mã thoát 0 = sạch; 1 = có phát hiện, hoặc bước `vite build` lỗi (khi đó output không có dòng `Quét bundle`); 2 = lỗi của công cụ quét (thiếu `apps/client/dist/index.html` chỉ gặp khi chạy thẳng `node tools/bundle-scan/index.mjs`, vì `pnpm scan:bundle` luôn build trước); báo cáo ở `test-results/bundle-scan.json`. Không chạy cùng lúc với Playwright (bước build xoá `apps/client/dist/e2e` mà Playwright đang dùng).

### 9. Bot tải (`pnpm bots`)

1. `docker compose up -d`, rồi ở terminal 2 (terminal sẽ chạy `pnpm bots` ở bước 3): `pnpm seed:bots` (cần 30 bot cho đo mobile: `$env:SEED_BOT_COUNT='30'; pnpm seed:bots`, cũng ở terminal 2 để `pnpm bots` đọc cùng giá trị).
2. Dừng `pnpm dev` đang chạy (nếu có). Terminal 1: `$env:DEV_TOOLS='true'; $env:RL_LOGIN_PER_10MIN_PER_IP='1000'; pnpm dev`. Biến của tiến trình thắng `apps/server/.env`; `DEV_TOOLS=true` bật `GET /api/dev/metrics` mà bot đọc, còn giới hạn đăng nhập phải nâng vì mọi bot và trình quan sát đăng nhập từ cùng một IP. Mỗi lượt cũng mở N + 1 kết nối socket (bot và trình quan sát), tính vào `RL_SOCKET_CONNECT_PER_MIN_PER_IP` (mặc định 60 mỗi 60 s trượt theo IP): chạy hơn khoảng 58 bot thì thêm `$env:RL_SOCKET_CONNECT_PER_MIN_PER_IP='<N + 2>'` vào lệnh trên; lượt trước dừng sớm (Ctrl+C hoặc lỗi) sau khi đã in `[ramp]` thì chờ 60 s rồi mới chạy lại (hai lượt 30 bot liền nhau là 62 kết nối).
3. Terminal 2: `pnpm bots --count 20 --map dawn_village --duration 300 --spread 600` (NT1-38, trình duyệt quan sát desktop). Đo mobile giả lập: `pnpm bots --count 30 --map dawn_village --duration 300 --spread 600 --observer mobile` (NT1-37). `pnpm bots` build lại `@dw/shared` nên server của `pnpm dev` (theo dõi `packages/shared/dist`) tự khởi động lại một lần trong vài giây (trình duyệt đang chơi sẽ thấy lớp phủ kết nối lại); công cụ chờ `GET /health` trả 200 tối đa 30 s rồi mới đăng nhập bot.
4. Kết quả JSON (`dw-load-report/1`) ở `load-results/<UTC>-<map>-c<N>-<observer>.json` (thư mục đã gitignore). Mã thoát 0 = không tiêu chí nào trượt, nhưng tiêu chí vẫn có thể "CHƯA ĐỦ SỐ ĐO" (`incomplete`, ví dụ `--observer none` hoặc lỡ lần đọc metrics làm cửa sổ tick bị gộp): chỉ tính đạt khi tóm tắt in `NT1-38: ĐẠT` (đo mobile: `NT1-37: ĐẠT`), tức `verdict.criteria['NT1-38'].status` (hoặc `['NT1-37']`) trong JSON là `pass`; 1 = có ngưỡng trượt; 2 = lỗi chuẩn bị (thông báo kèm cách sửa); 130 = dừng bằng Ctrl+C khi chạy thẳng công cụ (vẫn ghi báo cáo dở dang). Dưới `pnpm bots` trên Windows, Ctrl+C trả dấu nhắc ngay với mã thoát của pnpm (không phải 130) trong khi công cụ vẫn dọn dẹp: chờ dòng `File JSON:` rồi mới đóng terminal.
5. Xong thì đóng cả hai terminal (hoặc `Remove-Item Env:DEV_TOOLS, Env:RL_LOGIN_PER_10MIN_PER_IP, Env:RL_SOCKET_CONNECT_PER_MIN_PER_IP -ErrorAction SilentlyContinue` ở terminal 1 và `Remove-Item Env:SEED_BOT_COUNT -ErrorAction SilentlyContinue` ở terminal 2) rồi chạy lại `pnpm dev` bình thường. Các lần đăng nhập vừa rồi còn được tính vào giới hạn theo IP thêm 10 phút.

- Tuỳ chọn: `--observer desktop|mobile|none`, `--cpu-throttle`, `--seed`, `--warmup`, `--ramp-ms`, `--poll-ms`, `--chat-every`, `--server`, `--client`, `--out`, `--headed`; xem `pnpm bots --help`.
- Trình quan sát là Chromium bản đầy đủ chạy headless, mở client dev đang chạy (mặc định http://localhost:5173). Lần đầu công cụ tạo tài khoản `loadobserver` với nhân vật `QuanSat` (mật khẩu = `SEED_BOT_PASSWORD`); nếu `SEED_BOT_PASSWORD` đã đổi sau đó thì lệnh dừng với mã 2 và gợi ý cách sửa. Trình quan sát chỉ hỗ trợ `--map dawn_village`.
- Luật đạt/trượt và các pha chạy: [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) A-376..A-382, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) mục 15.2.

### 10. Tắt server êm và thử sập ([D-02, D-52](docs/DECISIONS.md))

`pnpm dev` + Ctrl+C trên Windows tương đương server sập (vị trí lệch tối đa 1 chu kỳ lưu 10 s). Muốn tắt êm:

1. `pnpm build` một lần.
2. Terminal 1 (PowerShell; không dùng Git Bash vì Ctrl+C có thể không tới được server): `cd apps/server; node --enable-source-maps dist/main.js` (nếu dùng cmd: `cd apps\server && node --enable-source-maps dist\main.js`).
3. Terminal 2: `pnpm --filter @dw/client dev` (client ở http://localhost:5173).
4. Nhấn Ctrl+C ở terminal 1: người chơi nhận thông báo máy chủ khởi động lại, server lưu mọi nhân vật rồi ghi log `shutdown.complete`. Mã thoát 0 khi lưu đủ; mã 1 khi còn nhân vật chưa lưu được (ví dụ PostgreSQL chết, có log error `persistence.unsaved_on_shutdown`). Kiểm mã thoát bằng `$LASTEXITCODE` (PowerShell) hoặc `echo %ERRORLEVEL%` (cmd).
5. Thử sập: lấy `pid` trong log `server.listening { port, pid }` rồi `taskkill /F /PID <pid>`.

Bật lại server thì client tự kết nối lại.

### 11. Chế độ bảo trì

Đặt `MAINTENANCE_MODE=true` trong `apps/server/.env` rồi khởi động lại server ([D-14, D-31](docs/DECISIONS.md)): đăng ký, đăng nhập, refresh và kết nối game của mọi tài khoản trừ `ADMIN` bị từ chối, màn đăng nhập hiện thông báo bảo trì. Đặt lại `false` rồi khởi động lại để tắt. GĐ1 không có lệnh CLI bảo trì.

### 12. Công cụ dev

Chỉ khi `NODE_ENV=development` và `DEV_TOOLS=true` (mặc định trong `.env` là `false`): `POST /api/dev/characters/:id/stats` đổi HP/KI/EXP của nhân vật và `GET /api/dev/metrics` (số đo tick, socket, byte; không cần Bearer). Chi tiết: [docs/PROTOCOL.md](docs/PROTOCOL.md) mục 10.5. Ở client dev, `window.__DW_DEBUG__` trong console trình duyệt cho xem trạng thái game (bản `pnpm build` không có).

### 13. Xử lý sự cố

- **Cổng đang bận.** Server báo `EADDRINUSE` (cổng 3000) hoặc Vite dừng vì cổng 5173 đã dùng: tìm tiến trình bằng `Get-NetTCPConnection -LocalPort 3000 | Select-Object OwningProcess`, rồi tắt nếu đó là tiến trình của bạn (ví dụ một `pnpm dev` cũ). Hoặc đổi cổng trong `apps/server/.env`: `PORT` (server; Vite đọc cùng giá trị để đặt proxy) và `CLIENT_PORT` (client); đổi `CLIENT_PORT` thì sửa luôn `CORS_ORIGINS` và `PUBLIC_APP_URL` theo cổng mới. Cổng 5432, 6379, 1025, 8025 bị chiếm (ví dụ đã cài PostgreSQL trên Windows): đặt `DW_PG_HOST_PORT`, `DW_REDIS_HOST_PORT`, `DW_SMTP_HOST_PORT`, `DW_MAILPIT_UI_HOST_PORT` trong file `.env` ở thư mục gốc repo rồi sửa `DATABASE_URL`, `DATABASE_URL_TEST`, `REDIS_URL`, `SMTP_PORT` trong `apps/server/.env` theo cổng mới ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) mục 15.3). Cổng e2e 3001/5180 bận: đặt `$env:DW_E2E_SERVER_PORT` và `$env:CLIENT_PORT` trước lệnh test.
- **Docker chưa chạy.** `docker compose up -d` báo không kết nối được Docker, hoặc `pnpm bootstrap` báo PostgreSQL không sẵn sàng sau 60 s: mở Docker Desktop, đợi khởi động xong, chạy lại `docker compose up -d`, kiểm `docker compose ps` thấy ba service `healthy`, rồi chạy lại lệnh vừa lỗi. `pnpm test:e2e` khi Docker tắt dừng với lỗi gợi ý kiểm Docker.
- **`.env` cũ.** `pnpm bootstrap` không bao giờ ghi đè `apps/server/.env` đã có. Sau khi cập nhật code, so file của bạn với `apps/server/.env.example`; biến thiếu trong `.env` thì server dùng giá trị mặc định dev. Muốn tạo lại từ đầu: đổi tên `apps/server/.env` (giữ bản cũ) rồi chạy `pnpm bootstrap`, sau đó `pnpm seed:bots` để cập nhật mật khẩu bot theo giá trị mới. Biến đặt trong terminal (`$env:...`) luôn thắng `.env` và còn hiệu lực tới khi đóng terminal đó.
- **`EPERM` khi seed lúc server đang chạy (Windows).** `pnpm bootstrap` và `pnpm db:seed` chỉ chạy `prisma generate` khi Prisma Client cũ hoặc chưa có (clone sạch, `schema.prisma` đổi, nâng Prisma); client đã khớp thì lệnh in `bỏ qua prisma generate` và seed chạy được cả khi server đang chạy. Cả hai lệnh build lại `@dw/shared` (`packages/shared/dist`), nên server API của `pnpm dev` (theo dõi thư mục đó) tự khởi động lại một hai lần: người chơi đang trong game bị ngắt kết nối. Khi phải generate mà server đang chạy (`pnpm dev` hoặc `node dist/main.js`), server giữ file engine của Prisma nên Prisma dừng với `EPERM: operation not permitted, rename … query_engine-windows.dll.node` và lệnh in hướng dẫn `dừng pnpm dev (Ctrl+C) rồi chạy lại lệnh vừa chạy`: dừng server rồi chạy lại lệnh. `pnpm seed:bots` không chạy `prisma generate` nên luôn chạy được khi server đang chạy ([docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) A-384, A-388).
- **Migration lỗi.** `pnpm bootstrap` báo `prisma migrate deploy` thất bại: xem lỗi Prisma và `DATABASE_URL`. Nếu DB dev lệch migration, `pnpm db:reset` sẽ **xoá sạch** dữ liệu dev, chỉ chạy khi chấp nhận mất dữ liệu.
- **Trình duyệt của Playwright.** `pnpm test:e2e` tự chạy `playwright install chromium firefox webkit`, `pnpm test:perf` và `pnpm bots` tự chạy `playwright install chromium`; lần đầu cần mạng. Không tải được thì dùng `DW_E2E_CHANNEL` như ở mục 8.
- **Sau proxy công ty.** `pnpm install` tải engine của Prisma; nếu lỗi mạng, đặt `$env:HTTPS_PROXY='http://<proxy>:<cổng>'` trong cùng terminal rồi chạy lại `pnpm install`.
- **Windows.** Lệnh mẫu dùng cú pháp PowerShell (`$env:TEN='giá trị'; lệnh`). Repo dùng LF (`.gitattributes`); không đổi cấu hình để Git tự chuyển file sang CRLF. Ctrl+C ở Git Bash có thể không tới được server: dùng PowerShell hoặc cmd khi cần tắt êm. Clone vào thư mục có đường dẫn ngắn để tránh lỗi đường dẫn quá dài.
- **429 khi đăng nhập hoặc đăng ký.** Giới hạn theo IP tính chung cho mọi client dev (cùng IP `127.0.0.1`); chờ hết cửa sổ hoặc nâng ngưỡng `RL_*` trong `apps/server/.env` rồi khởi động lại. Sai mật khẩu 5 lần thì tài khoản bị khoá đăng nhập 15 phút.

## Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/MASTER_SPEC.md](docs/MASTER_SPEC.md) | Đặc tả tổng của game |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Kiến trúc hệ thống, module, game loop, netcode, scale |
| [docs/DATABASE.md](docs/DATABASE.md) | Prisma schema toàn game, chống nhân đôi vật phẩm |
| [docs/PROTOCOL.md](docs/PROTOCOL.md) | Giao thức Socket.IO và REST |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Lộ trình các giai đoạn và tiêu chí nghiệm thu |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Các quyết định đã chốt (D-xx) |
| [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md) | Các giả định |
| [docs/ASSETS.md](docs/ASSETS.md) | Nguồn gốc và giấy phép asset |
| [docs/LEGAL.md](docs/LEGAL.md) | Quy tắc bản quyền |

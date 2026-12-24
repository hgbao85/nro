# DRAGON WORLD — Đặc tả giao thức mạng (PROTOCOL)

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản tài liệu | 1.0 |
| Ngày | 2026-11-27 |
| `PROTOCOL_VERSION` | `1` |
| Phạm vi | Toàn bộ giao thức Giai đoạn 1 (Socket.IO + REST) và danh mục event dự kiến GĐ2–GĐ8 |
| Mã nguồn tương ứng | `packages/shared/src/protocol/` (`events.ts`, `payloads.ts`, `schemas.ts`, `codes.ts`, `chat-text.ts`; kiểu và schema REST mục 10 tách riêng ở `rest-payloads.ts`, `rest-schemas.ts`), `packages/shared/src/constants/` (`game.ts`, `net.ts`); server `apps/server/src/modules/{session,movement,world,chat,auth,character,server-status,health}/`; client `apps/client/src/net/` |
| Quyết định áp dụng | [DECISIONS.md](DECISIONS.md): D-01, D-02, D-03, D-05, D-06, D-08…D-20, D-22, D-25, D-26…D-32, D-35, D-36, D-37, D-38, D-39, D-40, D-42, D-43, D-44, D-49, D-54, D-55 |
| Tài liệu liên quan | [ARCHITECTURE.md](ARCHITECTURE.md) · [DATABASE.md](DATABASE.md) · [MASTER_SPEC.md](MASTER_SPEC.md) · [ROADMAP.md](ROADMAP.md) · [ASSUMPTIONS.md](ASSUMPTIONS.md) · [ASSETS.md](ASSETS.md) · [LEGAL.md](LEGAL.md) |

Tài liệu này là **hợp đồng** giữa `@dw/client` và `@dw/server`: tên event, tên trường, hằng số, mã lỗi và thứ tự xử lý ở đây phải khớp từng ký tự với code GĐ1. Khi mâu thuẫn với [DECISIONS.md](DECISIONS.md) thì DECISIONS.md đúng. Quy tắc bản quyền (tên gọi, nội dung, asset) xem [LEGAL.md](LEGAL.md) (D-22); nguồn gốc asset tải theo map chỉ ghi ở [ASSETS.md](ASSETS.md) (D-25).

**Mục lục:** 1. Tổng quan · 2. Kết nối & xác thực · 3. Quy ước · 4. Hằng số & kiểu cơ bản · 5. Danh mục event GĐ1 · 6. Snapshot & delta · 7. Tick, sequence & đồng bộ thời gian · 8. Luồng · 8b. Chống gian lận & vi phạm · 9. Rate limit tổng hợp · 10. REST API GĐ1 · 11. Bảo mật giao thức · 12. Event dự kiến các giai đoạn sau · 13. Versioning & tương thích

---

## 1. Tổng quan

### 1.1 Hai kênh truyền

| Kênh | Công nghệ | Địa chỉ | Dùng cho |
|---|---|---|---|
| Realtime | Socket.IO 4.8.x (`socket.io` + `socket.io-client`) | namespace `/game`, path `/socket.io`, cùng cổng HTTP `3000` với REST (GĐ1 một tiến trình) | Mọi thứ trong game sau khi đã chọn nhân vật: input, snapshot, spawn/despawn, chat bản đồ, chỉ số, thông báo, kick, đồng bộ đồng hồ |
| REST | HTTP JSON (NestJS 11) | prefix `/api`, riêng `GET /health` ở đường dẫn gốc (D-19) | Đăng ký, đăng nhập, refresh, đăng xuất, quên/đặt lại mật khẩu, nhân vật, trạng thái máy chủ, điều khoản, health, công cụ dev |

- Transport Socket.IO: `['websocket', 'polling']` + `tryAllTransports: true` → luôn thử WebSocket trước, chỉ rơi xuống HTTP long-polling khi WebSocket bị chặn. Hai transport đi qua **cùng** middleware xác thực (TC-P1-AC-18).
- Dev: Vite `5173` proxy `/api` và `/socket.io` (bật `ws: true`) tới `http://localhost:3000`, nên client và API cùng origin; `CORS_ORIGINS` vẫn cho phép cả `http://localhost:5173` và `http://127.0.0.1:5173` để thử "2 trình duyệt" (D-06).
- Mỗi tài khoản chỉ có **một** socket game tại một thời điểm (D-10).

### 1.2 Mã hoá dữ liệu

- JSON UTF-8 qua parser mặc định của Socket.IO. Không dùng binary attachment: payload nhị phân từ client luôn trượt zod → `INVALID_PAYLOAD`.
- **Đường nóng dùng mảng tuple gọn** (không tên trường): `move:input` (C→S, 20/s) và `world:snapshot` (S→C, 20/s). Mọi event khác là object, tên trường camelCase.
- Đơn vị: toạ độ thế giới = pixel; gốc toạ độ map ở góc trên-trái, trục y hướng xuống; vị trí nhân vật = giữa đáy chân. Vận tốc px/s. Thời lượng ms. Tick là số nguyên đếm từ 0 khi tiến trình server khởi động.
- Số lớn (`exp`, `expToNext`, `power`, `potential`, `gold` — BigInt trong DB) gửi dạng **chuỗi thập phân** (`"1250000"`); client chỉ chuyển sang `BigInt` khi cần tính.
- Thời điểm: socket dùng epoch ms (`number`) theo đồng hồ server; REST dùng chuỗi ISO 8601 UTC (`"2026-11-27T08:00:00.000Z"`).
- Làm tròn: `self` trong snapshot 2 chữ số thập phân, entity khác số nguyên (§6.2).

### 1.3 Chính sách `PROTOCOL_VERSION`

- Số nguyên, hiện là `1`, khai báo ở `packages/shared/src/constants/net.ts`. Client gửi trong handshake; server chỉ chấp nhận **bằng đúng** giá trị của nó (GĐ1 không phục vụ song song nhiều phiên bản) → khác thì `connect_error` mã `PROTOCOL_MISMATCH` và client tải lại trang.
- Chỉ tăng khi có thay đổi phá vỡ tương thích; thêm trường tuỳ chọn hay event mới thì không tăng. Quy tắc đầy đủ ở §13.

### 1.4 Cấu hình Socket.IO

```ts
// apps/server/src/modules/session/game-socket.options.ts (trích)
export function gameSocketOptions(config: AppConfig, isClosing: () => boolean = () => false): Partial<ServerOptions> {
  return {
    path: SOCKET_PATH,                                  // '/socket.io'
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: config.SOCKET_MAX_PAYLOAD_BYTES, // 1024 byte mỗi message (D-08)
    pingInterval: config.SOCKET_PING_INTERVAL_MS,       // 5000: phát hiện mất kết nối im lặng trong ≤ 10 s
    pingTimeout: config.SOCKET_PING_TIMEOUT_MS,         // 5000
    connectTimeout: SOCKET_CONNECT_TIMEOUT_MS,          // 12000 = hạn tổng handshake 8 s + 4 s: engine chưa vào được
                                                        // namespace nào thì bị đóng (mặc định thư viện 45 s; A-273)
    perMessageDeflate: false,                           // message nhỏ (≤ 1.1 KB), nén tốn CPU hơn lợi
    serveClient: false,
    cors: { origin: [...config.CORS_ORIGINS], credentials: false }, // socket không dùng cookie
    allowRequest: gateAllowRequest(createOriginCheck(config.CORS_ORIGINS), isClosing),
    // gateAllowRequest: đang tắt server → HTTP 403 SERVER_SHUTTING_DOWN cho mọi handshake mới, trước cả kiểm Origin
    // (A-296, ARCHITECTURE.md mục 8.6). createOriginCheck (§11.5): WebSocket không chịu CORS nên tự kiểm Origin:
    // Origin ngoài danh sách → HTTP 403 ORIGIN_FORBIDDEN; không có Origin → cho qua
    // KHÔNG bật connectionStateRecovery: resume do server tự quản lý (§8.3)
  };
}

// apps/client/src/net/socket-factory.ts (trích) — chỉ nạp trong chunk của màn Game
const socket = io(SOCKET_NAMESPACE, {
  path: SOCKET_PATH,
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  autoConnect: false,              // chỉ connect sau khi chọn nhân vật
  forceNew: true,                  // mỗi phiên màn Game một Manager riêng
  reconnection: false,             // GameSocket tự hẹn mọi lần nối lại (A-216, lịch D-55 bên dưới)
  timeout: SOCKET_CONNECT_TIMEOUT_MS, // 10 000: hạn mở engine mặc định (hằng của client, net/connect-attempt.ts)
  auth: (cb) => auth(cb),          // §2.4; refresh lỗi thì KHÔNG gọi cb (không gửi CONNECT, không gửi token rỗng)
});
// GameIoSocket.connect(openTimeoutMs): mỗi lần thử một hạn mở engine riêng (D-55), 3 000 ở lần theo mốc, còn lại 10 000
//   socket.io.timeout(openTimeoutMs); socket.connect();
```

Backoff, phân nhánh khi refresh lỗi (§2.4) và CONNECT watchdog 12 s (tính từ lúc gửi gói CONNECT, `net/connect-attempt.ts`, A-356) nằm trong `GameSocket` (`apps/client/src/net/game-socket.ts`; lịch ở `net/reconnect-backoff.ts`; [DECISIONS.md](DECISIONS.md) D-55, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-216, A-386). Mọi lần tự nối lại đi qua một bộ hẹn giờ và một bộ đếm n (từ 0), đặt lại ở `session:welcome` và khi bấm Thử lại; r ∈ [0, 1) ngẫu nhiên ở mỗi lần hẹn, chỉ lệch lên:
- **Mốc t0** của một đợt mất kết nối = lúc hẹn backoff đầu tiên sau lần đặt lại gần nhất (mất transport, hoặc lần kết nối đầu hỏng). Đồng hồ là `performance.now()`, cùng gốc với hẹn giờ.
- **Lần theo mốc, n = 0..3:** chạy lúc max(bây giờ, t0 + `RECONNECT_GRACE_SLOTS_MS[n]` + r × `RECONNECT_SLOT_JITTER_MS`), tức 1–1,5 s; 3–3,5 s; 5,5–6 s; 8–8,5 s. Mốc tính từ t0 nên thời gian hỏng của từng lần không cộng dồn: lần trước hỏng chậm làm mốc đã qua thì thử ngay. Hạn mở engine của các lần này là `RECONNECT_OPEN_TIMEOUT_MS` = 3 000 ms.
- **Khoảng cách tối thiểu:** lần theo mốc còn phải bắt đầu ≥ 1 s (`SLOT_MIN_SPACING_MS`, hằng của client ở `net/reconnect-backoff.ts`) sau lần bắt đầu thử gần nhất, tính mọi đường (theo mốc, `RATE_LIMITED`, `connect()`/`pageshow`, Thử lại, refresh rồi nối lại). Mốc tính từ t0 mà t0 chỉ đặt lại ở welcome và Thử lại, nên không có cận này thì sau một lần thử bắt đầu muộn mọi mốc đã qua chạy dồn trong cùng một ms. Với mọi chuỗi lần theo mốc hỏng ngay hay treo tới hết hạn 3 s, cận này không đẩy lần nào ra quá max(lúc lần trước hỏng, mốc + 500 ms) (lần theo mốc 2 bắt đầu muộn nhất 7,5 s, + 1 s = 8,5 s), nên bảng dưới và các bảo đảm giữ nguyên; chỉ lần bắt đầu muộn hơn mốc của nó (`RATE_LIMITED`, `pageshow`, refresh chậm, auth chậm sau khi mở engine) mới đẩy lần kế. Ví dụ: `RATE_LIMITED` ở mốc đầu với `retryAfterMs` 20 s rồi các lần sau hỏng ngay → 1; 21; 22; 23; 24 s (trước đây 4 lần ở 21 s); `pageshow` sau bfcache khi các mốc đã qua → nối ngay rồi +1 s, +2 s; refresh rồi nối lại chờ token 9 s → thử ngay một lần rồi các mốc sau cách nhau 1 s.
- **Lần n ≥ 4:** bây giờ + `RECONNECT_DELAY_MAX_MS` × (1 + r × `RECONNECT_RANDOMIZATION_FACTOR`), tức 12–15 s sau lần hỏng trước; hạn mở engine 10 s.
- **Hạn mở engine** (`timeout` của Manager: TCP, WebSocket hoặc polling, tới gói open của engine.io) đặt lại ở mỗi lần thử bằng `socket.io.timeout(ms)` ngay trước `socket.connect()`; socket.io-client 4.8 đọc giá trị này ở mỗi lần mở và xoá hẹn ngay khi engine mở. Lần thử theo mốc: 3 000 ms. Mọi lần khác (lần đầu, Thử lại, refresh rồi nối lại sau `AUTH_*`, `RATE_LIMITED`, `pageshow`, n ≥ 4): `SOCKET_CONNECT_TIMEOUT_MS` = 10 000 ms, hằng của client ở `net/connect-attempt.ts`, khác hằng cùng tên 12 000 của server dùng cho `connectTimeout` ở trên. Hết hạn → `connect_error` không có `data` → hẹn lần kế như mất transport, không tính `INTERNAL`. Thời gian hàm `auth` chờ refresh (không có hạn, §2.4) và thời gian sau khi gửi CONNECT (watchdog 12 s) không thuộc hạn này; hai hạn không chồng nhau.
- `RATE_LIMITED`: chờ `retryAfterMs` + 0–500 ms (thiếu `retryAfterMs` thì `RECONNECT_DELAY_MS` = 1 000 ms + 0–500 ms), không tăng n, không tiêu mốc; lần backoff kế vẫn theo mốc tính từ t0, nhưng bắt đầu ít nhất 1 s sau lần thử sau `RATE_LIMITED` (khoảng cách tối thiểu ở trên).
- `INTERNAL`, mã lạ và watchdog đi cùng lịch; lần thứ 5 liên tiếp → khung `game-error` (§2.3, A-249). Lần kết nối đầu nhận `INTERNAL` (t0 = lúc đó) và server tiếp tục trả `INTERNAL` ngay thì lần thứ 5 là lần ở mốc cuối, khoảng t0 + 8–8,5 s (lịch trước D-55: 15–20,5 s); sau khi rớt kết nối thì lần thứ 5 là lần đầu sau các mốc, 20–23,5 s (unit `net/game-socket-reconnect-schedule.spec.ts`). Client không có giới hạn số lần riêng: server giới hạn (D-28), lịch tự giữ dưới mức đó.

Mốc bắt đầu lần thử khi mất kết nối lúc t0 = 0 (khoảng ứng với r từ 0 tới gần 1):

| Trường hợp | Lần 1 | Lần 2 | Lần 3 | Lần 4 | Từ lần 5 |
|---|---|---|---|---|---|
| Mỗi lần hỏng ngay (mất mạng, bị từ chối kết nối, HTTP 403) | 1–1,5 s | 3–3,5 s | 5,5–6 s | 8–8,5 s | 12–15 s sau lần hỏng trước (lần 5: 20–23,5 s) |
| Mỗi lần treo tới hết hạn mở 3 s (gói tin bị bỏ) | 1–1,5 s | 4–4,5 s (hết hạn lần 1, mốc 3 s đã qua) | 7–7,5 s | 10–10,5 s | 12–15 s sau lần hỏng trước (lần 5: 25–28,5 s) |

Bảo đảm (unit test ở `net/reconnect-backoff.spec.ts`, `net/reconnect-backoff-spacing.spec.ts`, `net/game-socket-reconnect-schedule.spec.ts`, `net/socket-factory.spec.ts`; bất biến theo hằng ở `packages/shared/src/constants/constants.spec.ts`):
- Cắt mạng 5 s, các lần thử hỏng ngay: lần thử đầu tiên bắt đầu sau khi có mạng là lần 3 ở 5,5–6 s, còn ≥ 4 s trước khi hết grace 10 s; lần 4 (8–8,5 s) là lần dự phòng. Các lần thử treo: lần 2 (4–4,5 s) treo tới 7–7,5 s, lần 3 bắt đầu ngay khi đó, vẫn trước grace.
- Luôn có ít nhất 2 lần thử bắt đầu trước `RECONNECT_GRACE_MS` = 10 s: 4 lần khi hỏng ngay, 3 lần khi mỗi lần treo tới hết hạn 3 s.
- Mọi cửa sổ trượt 60 s có ≤ 8 lần bắt đầu kết nối (đã qua các mốc: 4–5 lần/phút); cộng lần kết nối ngay trước khi rớt là 9, dưới giới hạn 10 kết nối/phút/tài khoản của D-28 (TC-P1-NET-08). Đặt lại (welcome, Thử lại) bắt đầu đợt mới với t0 mới.
- Hai lần bắt đầu liên tiếp mà lần sau là lần theo mốc luôn cách nhau ≥ 1 s, kể cả sau `RATE_LIMITED` chờ lâu, `pageshow` hay refresh chậm.

Độ dài cắt mạng → kết quả mong đợi, mô hình hỏng nhanh (proxy cắt mạng của QA, `e2e/network-cut.spec.ts`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-387): lúc cắt mọi kết nối bị đóng, server thấy `transport close` ngay và bắt đầu grace 10 s; trong lúc cắt mọi kết nối mới bị từ chối ngay, nên mỗi lần thử hỏng nhanh rồi chờ mốc kế. Client cũng thấy socket đóng gần như ngay nên t0 ≈ lúc cắt (độ trễ phát hiện cộng hẹn giờ trễ, e2e đo được tới khoảng 220 ms khi máy bận); các lần thử bắt đầu ở t0 + 1–1,5; 3–3,5; 5,5–6; 8–8,5 s, sau đó 12–15 s sau lần hỏng trước. Lần thử đầu tiên bắt đầu từ lúc hết cắt trở đi là lần nối được; handshake bình thường trên localhost ≤ 0,5 s. Mốc trong bảng tính từ lúc cắt:

| Độ dài cắt | Lần bị từ chối | Lần nối được | `session:welcome` | Kết quả |
|---|---|---|---|---|
| 3 s | lần 1 | lần 2 (3–3,5 s) | khoảng 3–4 s | `resumed: true` |
| 5 s | lần 1, 2 | lần 3 (5,5–6 s) | khoảng 5,5–6,5 s | `resumed: true`, còn ≥ 3,5 s trước grace |
| 7 s | lần 1–3 | lần 4 (8–8,5 s) | khoảng 8,0–9,0 s | `resumed: true` nếu handshake < 1,5 s (handshake ≤ 0,5 s thì còn ≥ 1 s trước grace) |
| 9 s | lần 1–4 | lần 5 (20–23,5 s) | khoảng 20–24 s | `resumed: false`: grace đã hết, entity đã bị gỡ và lưu; vào lại nạp vị trí từ DB, lệch ≤ 32 px (NT1-51) |

Biên bảo đảm: hết cắt trước 8,0 s thì lần 4 (mốc n = 3, bắt đầu ≥ 8,0 s) luôn bắt đầu sau khi có mạng, nên cắt tới khoảng 7,9 s luôn resume (nếu handshake < 1,5 s); hết cắt trong 8,0–8,5 s thì tuỳ độ lệch ngẫu nhiên r của lần 4; cắt quá 8,5 s thì cả 4 lần theo mốc đều bắt đầu trong lúc cắt, không bao giờ resume. Các biên này tính từ t0: client phát hiện mất kết nối muộn hơn lúc cắt, cộng hẹn giờ trễ, tổng là độ trôi δ ms (e2e đo được tới khoảng 220 ms khi máy chạy 2 worker, A-387), thì cả ba biên dời muộn thêm δ, còn quỹ handshake trước grace bớt δ. Lần 2 của dòng 3 s bắt đầu ≥ t0 + 3 000 ms ≥ lúc hết cắt (hẹn giờ làm tròn ms chỉ có thể chạy sớm ≤ 0,5 ms), nên luôn nối được. E2E phân loại ma trận tuỳ chọn bằng biên thận trọng có lề 0,5 s cho δ (`e2e/support/cut-outcome.ts`, không phải ngưỡng của gate): cắt ≤ 5 000 ms kiểm `resumed: true` trước grace (lần 3 bắt đầu ≥ 5,5 s nên lần nối được là lần ≤ 3, còn khoảng 4 s − δ cho handshake); ≥ 9 000 ms kiểm nạp lại từ DB (`resumed: false`, cùng map, lệch ≤ 32 px; lần 4 bắt đầu chậm nhất 8,5 s + δ); ở giữa chỉ ghi lại: lần nối được có thể là lần 4, chỉ còn 1,5 s − δ cho handshake, nên trên máy bận (handshake từng đo tới 3,6 s, A-387) cắt 6–8 s có thể không resume dù client đúng lịch. Đo e2e ngày 2026-12-23 (A-387): cắt 3; 5; 7; 9 s → welcome ở 3,5; 5,9; 8,6; 23,6 s, ba ca đầu resume, ca 9 s nạp từ DB lệch 0 px; cắt 5 s, 8 lượt: welcome 5,6–8,6 s, luôn resume (8,6 s là lượt có handshake 2,6 s khi máy chạy 2 worker). Mô hình treo (gói tin bị bỏ im lặng, không có lỗi trả về): mỗi lần thử trong lúc cắt treo tới hết hạn mở 3 s, các lần thử bắt đầu ở 1–1,5; 4–4,5; 7–7,5 s (dòng thứ hai của bảng mốc ở trên), nên cắt tới khoảng 7 s vẫn còn lần 3 bắt đầu sau khi có mạng và trước grace; mất mạng im lặng thật thì t0 là lúc client phát hiện qua ping (giới hạn (3) của A-386); e2e NT1-30 "mạng treo" ở `e2e/reconnect.spec.ts` kiểm biến thể này (lần thử bị giữ ở CONNECTING, thả lúc hết 5 s).

Giới hạn (A-386): lịch giả định grace mặc định 10 s, client không nhận giá trị `RECONNECT_GRACE_MS` thật của server (env, `session:welcome` không gửi); t0 là lúc client phát hiện mất kết nối, server có thể bắt đầu grace sớm hơn (mất mạng im lặng); hạn mở 3 s có thể quá ngắn trên mạng chậm, khi đó cả 4 lần theo mốc bị huỷ và lần nối được tới sau grace (`resumed: false`); mạng chập chờn (nối được rồi rớt liên tục) vẫn có thể chạm giới hạn D-28 vì mỗi lần nối được là một kết nối mới, khi đó client theo nhánh `RATE_LIMITED`.

Gắn vào NestJS 11: option của `@WebSocketGateway()` được đọc lúc khai báo decorator, trước khi có config zod, nên mọi option engine (`path`, `cors`, `allowRequest`, heartbeat, `maxHttpBufferSize`...) đi qua adapter. `app.factory.ts` (`configureApp`, dùng chung cho `main.ts` và integration test) gọi `app.useWebSocketAdapter(new GameIoAdapter(app, config))`; `GameIoAdapter extends IoAdapter` ghi đè `createIOServer(port, options)` và tự dựng `new Server(this.httpServer, { ...options, ...gameSocketOptions(config, () => this.isClosing()) })` từ chính bản `socket.io` mà `@dw/server` phụ thuộc (không gọi `super.createIOServer`, vì `@nestjs/platform-socket.io` có thể phân giải sang một bản socket.io khác), rồi gắn middleware từ chối mọi CONNECT tới namespace mặc định `/` (`connect_error` `PROTOCOL_MISMATCH`; Socket.IO luôn tạo `/`, mà `/` không có handshake hay giới hạn kết nối D-28 nên nếu nhận thì socket ngồi lì không giới hạn, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-273); cổng khác 0 (gateway không dùng chung HTTP server của app) → lỗi cấu hình lúc khởi động. `@WebSocketGateway({ namespace: SOCKET_NAMESPACE })` không chứa option engine nào. Với namespace, NestJS truyền `Namespace` `/game` (không phải `Server`) vào `afterInit(nsp)` và `@WebSocketServer()`; gateway gọi `nsp.use(handshakeGuard)` (§2.2) và gắn `nsp` vào `WorldTransport` ([ARCHITECTURE.md](ARCHITECTURE.md) AR-07).

---

## 2. Kết nối & xác thực

### 2.1 Handshake `auth`

```ts
// packages/shared/src/protocol/payloads.ts
export interface HandshakeAuth {
  token: string;            // access JWT HS256, sống 15 phút (D-12)
  characterId: string;      // UUID nhân vật đã chọn ở màn CharacterSelect
  protocolVersion: number;  // PROTOCOL_VERSION của bundle client
  clientVersion: string;    // import.meta.env.VITE_APP_VERSION, semver, ví dụ "0.1.0"
}
export interface AccessTokenClaims { sub: string; sid: string; role: AccountRole; iat: number; exp: number }

// packages/shared/src/protocol/schemas.ts — kiểm theo từng phần để trả đúng mã lỗi (§2.2)
export const HandshakeVersionSchema = z.object({
  protocolVersion: z.number().int().min(1).max(65535),
  clientVersion: z.string().max(32).regex(/^\d{1,3}\.\d{1,3}\.\d{1,4}(-[0-9A-Za-z.]{1,20})?$/),
});
export const HandshakeTokenSchema = z.string().min(16).max(1024);
export const HandshakeCharacterSchema = z.string().uuid();
```

Gói CONNECT chứa `auth` dài khoảng 350–450 byte, nằm dưới giới hạn 1 KB (D-08).

### 2.2 Thứ tự kiểm tra tại server

Middleware `nsp.use(handshakeGuard)` (namespace `/game`, đăng ký trong `afterInit`, §1.4) chạy tuần tự, dừng ở bước hỏng đầu tiên. Bước rẻ (Redis, so sánh) chạy trước bước đắt (DB).

| # | Kiểm tra | Nguồn | Hỏng → `err.data.code` |
|---|---|---|---|
| 0 | Số lần kết nối theo IP ≤ `RL_SOCKET_CONNECT_PER_MIN_PER_IP` = 60/phút (D-28) | Redis `rl:socket_ip:{ip}` | `RATE_LIMITED` (+ `retryAfterMs`) |
| 1 | `protocolVersion === PROTOCOL_VERSION` và `clientVersion` ≥ `MIN_CLIENT_VERSION` | handshake + env | `PROTOCOL_MISMATCH` |
| 2 | Xác minh JWT: chỉ `algorithms: ['HS256']`, khoá `JWT_ACCESS_SECRET`, có `sub`/`sid`/`role`, `exp` còn hạn (lệch đồng hồ cho phép 5 s) | `@nestjs/jwt` | `AUTH_EXPIRED` nếu chỉ hết hạn; mọi lỗi khác (`alg: none`, sai chữ ký, sai định dạng) → `AUTH_INVALID` |
| 3 | Số lần kết nối theo tài khoản ≤ `RL_SOCKET_CONNECT_PER_MIN_PER_ACCOUNT` = 10/phút (D-28) | Redis `rl:socket_acc:{accountId}` | `RATE_LIMITED` |
| 4 | Phiên chưa bị thu hồi | RAM `PendingRevocations` (sid vừa thu hồi mà key Redis chưa ghi xong, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-181) rồi Redis `auth:revoked:sid:{sid}`; vừa khởi động mà danh sách chưa nạp lại xong từ DB thì token có `iat` ≤ lúc khởi động chưa kiểm được | `AUTH_INVALID`; chưa nạp lại xong → `INTERNAL` (như Redis lỗi) |
| 5 | Tài khoản không bị khoá (`status ≠ BANNED`) | DB `accounts` | `ACCOUNT_BANNED` |
| 6 | Nếu `MAINTENANCE_MODE=true` thì role (đọc từ DB, không tin claim cũ) phải là `ADMIN` (D-14) | env + DB | `MAINTENANCE` |
| 7 | `characterId` đúng định dạng UUID, thuộc `sub`, `deletedAt IS NULL` (bước 5–7 là một truy vấn join) | DB `characters` | `CHARACTER_NOT_FOUND` |
| 8 | Presence: tài khoản đang online? Lập kế hoạch `resume` (cùng nhân vật, entity còn trong RAM), `takeover` (nhân vật khác) hoặc `fresh` — **chưa thực thi** | Redis `presence:acc:{accountId}` + RAM | không lỗi: kết nối mới luôn thắng (D-10) |
| 9 | Sức chứa: map đã lưu của nhân vật còn instance chưa đầy (`MAP_INSTANCE_CAPACITY` = 50) hoặc còn được tạo instance mới (≤ `MAX_INSTANCES_PER_MAP`). Bỏ qua khi `resume` | RAM `MapInstance` | `SERVER_FULL` |
| 10 | Thực thi kế hoạch: `kicked { reason: 'LOGGED_IN_ELSEWHERE' }` cho socket cũ, ghi presence, gán `socket.data`. Kiểm lại kế hoạch ngay trước khi thực thi và chạy đồng bộ (không `await` xen giữa lúc kiểm lại và lúc gắn socket vào entity): `resume` khi nhân vật được chọn còn entity trong RAM (có socket, LINKDEAD hoặc LOADING không socket, kể cả đã quá `linkdeadUntil` mà chưa bị gỡ vì handshake này giữ khoá tài khoản; [ASSUMPTIONS.md](ASSUMPTIONS.md) A-287). Nếu entity đã bị gỡ trong lúc chờ Redis/DB thì đổi sang `fresh`: chờ bản lưu đang chờ flush xong (≤ 5 s, quá hạn → `INTERNAL`, [ARCHITECTURE.md](ARCHITECTURE.md) AR-14), chạy lại bước 9 rồi mới nạp từ DB. Trong lúc tài khoản giữ khoá handshake theo `accountId` (§8.5), tick không gỡ entity LINKDEAD của tài khoản đó | Redis + RAM | `INTERNAL` (chỉ khi chờ flush quá hạn) |

Ghi chú triển khai (M3):
- Bước 1 chạy trước JWT: thiếu `auth`, `auth` không phải object, hoặc thiếu/sai dạng `protocolVersion`/`clientVersion` → `PROTOCOL_MISMATCH`; thiếu `token` chỉ là `AUTH_INVALID` khi hai trường phiên bản hợp lệ ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-193). `clientVersion` so với `MIN_CLIENT_VERSION` theo x.y.z bằng `isVersionBelow` dùng chung của `@dw/shared` (A-194).
- Cả handshake có hạn tổng 8 s, tính mọi lần chờ (Redis, PostgreSQL, khoá theo tài khoản, bản lưu đang chờ, thông báo); quá hạn → `INTERNAL` và khoá tài khoản được nhả (A-196).
- Bước 10 chạy đồng bộ ngay sau lần chờ cuối, trước mọi thay đổi trạng thái: kiểm `socket.conn.readyState === 'open'`, `sid` còn trong `PendingRevocations` hoặc vừa bị thu hồi trong lúc handshake → `AUTH_INVALID`, tài khoản vừa bị khoá → `ACCOUNT_BANNED`, nhân vật vừa bị xoá → `CHARACTER_NOT_FOUND` (dấu của domain event `SessionRevoked`/`AccountBanned`/`CharacterDeleted` giữ trong RAM 9 s, dài hơn hạn tổng handshake, A-272), kế hoạch đổi so với lần lập trước → lập lại đúng một lần (vẫn đổi → `INTERNAL`), khu vừa đầy → `SERVER_FULL`. Socket đã gắn mà 5 s sau chưa có sự kiện `connection` thì entity được lưu và gỡ (log `session.orphaned`) (A-196, A-197, A-198).

Redis hoặc PostgreSQL lỗi ở bất kỳ bước nào → từ chối (fail-closed) với `INTERNAL`, không bỏ qua kiểm tra ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-51). `ACCOUNT_BANNED` và `MAINTENANCE` chỉ trả sau khi JWT hợp lệ nên không lộ thông tin cho người không có phiên.

### 2.3 `connect_error`: payload và phản ứng của client

```ts
export interface ConnectErrorData { code: HandshakeErrorCode; message: string; retryAfterMs?: number }
// server: const err = Object.assign(new Error(code), { data: { code, message } satisfies ConnectErrorData }); next(err);
// client: socket.on('connect_error', (err) => handleConnectError((err as Error & { data?: ConnectErrorData }).data));
```

Lỗi do middleware từ chối thì Socket.IO client **không tự kết nối lại** (`socket.active === false`); client quyết định theo mã:

| Mã | `message` (vi) | Client làm gì |
|---|---|---|
| `PROTOCOL_MISMATCH` | "Đã có phiên bản mới, đang tải lại…" | `location.reload()` một lần (cờ `sessionStorage` `dw:reloaded-for-version` chống vòng lặp, giá trị cờ `handshake`; đã có cờ (kể cả cờ `boot` do Boot đặt) thì không tải lại nữa. Cờ `handshake` chỉ được xoá sau `session:welcome`; Boot chỉ xoá cờ `boot` của chính nó ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-183), nên lần lỗi thứ hai luôn tới được màn báo lỗi); lần sau vẫn lỗi → màn báo lỗi |
| `AUTH_EXPIRED` | "Phiên đăng nhập hết hạn" | `POST /api/auth/refresh` rồi `socket.connect()`; refresh 401 → màn Login; refresh lỗi mã khác → phân nhánh như §2.4 |
| `AUTH_INVALID` | "Phiên đăng nhập không hợp lệ" | thử refresh đúng 1 lần; refresh 401 hoặc kết nối lại vẫn `AUTH_INVALID` → xoá token trong RAM, màn Login; refresh lỗi mã khác → phân nhánh như §2.4 |
| `RATE_LIMITED` | "Kết nối quá nhanh, thử lại sau ít giây" | chờ `retryAfterMs` + ngẫu nhiên 0–500 ms rồi `socket.connect()` (thiếu `retryAfterMs` thì `RECONNECT_DELAY_MS` = 1 s); không tiêu mốc của lịch §1.4 (D-55) |
| `ACCOUNT_BANNED` | "Tài khoản đã bị khoá" | đăng xuất cục bộ, màn Login kèm thông báo |
| `MAINTENANCE` | nội dung thông báo bảo trì đang hiệu lực (`getPublicStatus().maintenance.message`; không có thì câu mặc định, A-210) | màn bảo trì, gọi `GET /api/public/status` mỗi 30 s; hết bảo trì → về CharacterSelect |
| `CHARACTER_NOT_FOUND` | "Nhân vật không tồn tại" | về CharacterSelect và tải lại danh sách |
| `SERVER_FULL` | "Máy chủ đã đầy, vui lòng thử lại sau" | về CharacterSelect, nút "Thử lại" |
| `INTERNAL` | "Máy chủ đang gặp sự cố" | thử lại theo lịch nối lại §1.4 (D-55, A-216); lần `INTERNAL` thứ 5 liên tiếp (tính cả mã lạ và quá 12 s kể từ lúc gửi gói CONNECT mà chưa có `session:welcome`; thời gian hàm `auth` chờ refresh không tính, QA-P1-14, A-356) → màn báo lỗi (A-249) |

### 2.4 `auth` là hàm (reconnect luôn có token mới)

Socket.IO gọi hàm `auth` ở **mỗi** lần thử kết nối, kể cả tự kết nối lại, nên client luôn gửi access token còn hạn. Token hết hạn giữa phiên **không** làm đứt socket đang mở; chỉ lần kết nối sau mới cần token mới (D-10). Nếu lần refresh trong `getAccessToken` lỗi, hàm `auth` không gọi `cb` (không gửi token rỗng), client dừng kết nối (`socket.disconnect()`) rồi phân nhánh theo mã lỗi của refresh (`handleRefreshFailure` bên dưới):
- 401 `REFRESH_INVALID`: mất phiên duy nhất, xoá token trong RAM, về màn Login.
- 403 `ACCOUNT_BANNED`: về màn Login kèm thông báo theo §2.3.
- 503 `MAINTENANCE`: về màn bảo trì theo §2.3.
- 503 `SERVICE_UNAVAILABLE`, 429 `RATE_LIMITED`, 500 `INTERNAL` hoặc lỗi mạng: **không** đăng xuất; giữ overlay `reconnecting` và thử `socket.connect()` lại với backoff của §1.4.

Ở các nhánh 403, 503 và 429, refresh bị từ chối trước khi xoay nên cookie `dw_rt` vẫn giữ token cũ còn hiệu lực (D-43, §10.5). Với 500 hoặc lỗi mạng, nếu server đã xoay mà phản hồi bị mất thì lần refresh sau bị coi là dùng lại: server trả 401 `REFRESH_INVALID` và client đi nhánh 401 (hạn chế đã biết ở §10.5).

`POST /api/auth/refresh` không có hạn phía client (QA-P1-14, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-355): client không bao giờ tự huỷ request refresh theo hẹn giờ, vì huỷ ở client không dừng server xoay token, còn gửi lại cookie cũ thì D-43 coi là dùng lại. Request đang chạy (và Web Lock `dw-auth-refresh`) được giữ tới khi có phản hồi hoặc trình duyệt báo lỗi mạng; mọi người gọi trong tab (REST, Boot, refresh chủ động, hàm `auth` của socket) dùng chung nó, nên trong lúc chờ cookie không bao giờ bị gửi lần thứ hai. Phản hồi refresh tới sau khi phiên của tab đã đổi (đăng xuất, hoặc mất phiên rồi đăng nhập lại) là kết quả cũ: không xoá hay ghi đè phiên hiện tại, không đổi màn. Đăng nhập, đăng ký và đăng xuất chờ refresh đang chạy trong tab rồi gửi request khi đang giữ Web Lock `dw-auth-refresh`; tổng thời gian chờ tối đa 15 s, quá hạn thì báo `NETWORK` mà không gửi request (bấm lại để thử), nên request đăng xuất mang cookie mới nhất, không chạy song song với refresh, và không phản hồi refresh nào ghi cookie sau phản hồi của ba request này ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-355). Các request REST khác, kể cả ba request trên sau khi đã gửi, vẫn có hạn 15 s. Trong lúc hàm `auth` chờ token, CONNECT watchdog 12 s chưa chạy (chỉ bật lúc gửi gói CONNECT); engine bị server đóng vì `connectTimeout` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-273) thì client hẹn backoff như mất transport, lần thử sau dùng chung lần refresh đang chạy, không tính `INTERNAL` (A-356).

```ts
// apps/client/src/net/game-socket.ts
async function buildHandshakeAuth(characterId: string): Promise<HandshakeAuth> {
  // getAccessToken tự gọi POST /api/auth/refresh nếu token trong RAM còn < 30 s,
  // dùng navigator.locks.request('dw-auth-refresh', …) để các tab không refresh đồng thời.
  const token = await authClient.getAccessToken({ minValidityMs: 30_000 });
  return { token, characterId, protocolVersion: PROTOCOL_VERSION, clientVersion: import.meta.env.VITE_APP_VERSION };
}

// getAccessToken ném AuthRefreshError { code, status, retryAfterSec, hadSession }: `error.code` của §10.2, 'NETWORK' khi không gọi được
// server, 'BAD_RESPONSE' khi phản hồi sai dạng, hoặc 'ACCOUNT_CHANGED' (chỉ ở client) khi refresh trả tài khoản khác tabAccountId (D-27).
// Bản dùng chung cho REST, Boot, refresh chủ động và game-socket: apps/client/src/net/refresh-failure.ts, trả nhánh
// 'logged-out' | 'banned' | 'account-changed' | 'maintenance' | 'transient'; game-socket gọi scheduleReconnect() ở nhánh 'transient'.
function handleRefreshFailure(err: unknown): void {
  const code = err instanceof AuthRefreshError ? err.code : 'NETWORK';
  switch (code) {
    case 'REFRESH_INVALID':                       // 401: mất phiên
      authClient.clearAccessToken();
      return showScreen('login');
    case 'ACCOUNT_BANNED':                        // 403: về Login kèm thông báo (§2.3)
      authClient.clearAccessToken();
      return showScreen('login', { notice: 'ACCOUNT_BANNED' });
    case 'ACCOUNT_CHANGED':                       // D-27: tab khác đã đổi tài khoản; không gọi /api/auth/logout
      authClient.clearAccessToken();
      return showScreen('login', { notice: 'ACCOUNT_CHANGED' });
    case 'MAINTENANCE':                           // 503: màn bảo trì (§2.3), cookie giữ nguyên (D-43)
      return showScreen('maintenance');
    default:                                      // 503 SERVICE_UNAVAILABLE, 429 RATE_LIMITED, 500, lỗi mạng: không đăng xuất
      return scheduleReconnect();                 // overlay reconnecting, socket.connect() theo lịch nối lại §1.4 (D-55)
  }
}
```

### 2.5 Vì sao token không nằm trong query string

- URL (kể cả `?token=…`) bị ghi vào access log của reverse proxy/load balancer, log `pino-http` (`req.url`), lịch sử trình duyệt và công cụ giám sát; với transport polling, query lặp lại trên **mọi** request HTTP.
- URL có thể lộ qua header `Referer`, extension trình duyệt, ảnh chụp màn hình công cụ dev.
- `auth` của Socket.IO 4 nằm trong **gói CONNECT** (thân message sau khi transport mở), áp dụng cho cả websocket và polling, không xuất hiện trong URL.
- Socket không dùng cookie: không có nguy cơ cross-site WebSocket hijacking; cookie `dw_rt` có `Path=/api/auth` nên không bao giờ được gửi tới `/socket.io`.

### 2.6 Sơ đồ handshake

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant GW as Game Gateway
    participant R as Redis
    participant DB as PostgreSQL
    C->>GW: CONNECT namespace game, auth gồm token, characterId, protocolVersion, clientVersion
    GW->>R: Bước 0 rl socket_ip
    GW->>GW: Bước 1 phiên bản, bước 2 verify JWT HS256
    GW->>R: Bước 3 rl socket_acc, bước 4 auth:revoked:sid
    GW->>DB: Bước 5 đến 7 account status, role, character
    GW->>R: Bước 8 đọc presence:acc, lập kế hoạch
    GW->>GW: Bước 9 kiểm sức chứa instance
    alt Hỏng ở bước 0 hoặc 3
        GW-->>C: connect_error RATE_LIMITED kèm retryAfterMs
    else Hỏng ở bước 1
        GW-->>C: connect_error PROTOCOL_MISMATCH
    else Hỏng ở bước 2 hoặc 4
        GW-->>C: connect_error AUTH_EXPIRED hoặc AUTH_INVALID
    else Hỏng ở bước 5 đến 7
        GW-->>C: connect_error ACCOUNT_BANNED, MAINTENANCE hoặc CHARACTER_NOT_FOUND
    else Hỏng ở bước 9
        GW-->>C: connect_error SERVER_FULL
    else Qua đủ các bước
        GW->>R: Bước 10 ghi presence, kick socket cũ nếu có
        GW-->>C: Kết nối thành công
        GW-->>C: session:welcome
        GW-->>C: map:enter
    end
    Note over C,GW: Mỗi bước dừng ngay khi hỏng, các bước sau không chạy
```

### 2.7 Thứ tự event sau khi kết nối thành công

1. `session:welcome` → 2. `map:enter` → 3. client gửi `map:ready` (ack) → 4. `entity:spawn` (toàn bộ AOI) → 5. `player:stats` → 6. `system:notice` cho thông báo bảo trì/sự kiện đang hiệu lực (chỉ khi `resumed: false`), mỗi thông báo kiểu `maintenance` kèm ngay sau nó một `chat:message { channel: 'system' }` cùng nội dung (§5.14, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-294) → 7. `world:snapshot` mỗi `SNAPSHOT_EVERY_N_TICKS` tick. Bước 4–6 được gửi ở bước gửi (4b) của tick kế tiếp sau ack, trước `world:snapshot` của tick đó (§5.4). Socket.IO bảo đảm thứ tự message trên một socket; trong cùng một tick server luôn gửi `entity:despawn` → `entity:spawn` → `world:snapshot`.

### 2.8 Ngắt kết nối

| Lý do `disconnect` phía server | Nguyên nhân thường gặp | Xử lý entity |
|---|---|---|
| `client namespace disconnect` | client gọi `socket.disconnect()` khi đăng xuất, "Về chọn nhân vật", đổi tài khoản (D-27), lỗi chặn ở client hoặc trong handler `pagehide` | lưu DB, gỡ entity, despawn, xoá presence **ngay** (D-26) |
| `transport close`, `transport error`, `ping timeout`, `parse error`, `server namespace disconnect`, `forced close`, `forced server close` mà phiên **không** bị kick | mất mạng, đóng tab mà gói DISCONNECT chưa kịp đi, message hỏng hoặc vượt 1 KB | `LINKDEAD` (entity đang `LOADING` giữ `LOADING`), giữ `RECONNECT_GRACE_MS` = 10 000 ms (D-10, D-26); hết hạn thì lưu DB + gỡ ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-285, A-286, A-288) |
| mọi lý do, khi phiên đã bị kick | server ngắt sau khi gửi `kicked` (`server namespace disconnect`) | lưu DB, gỡ entity **ngay** theo lý do kick (§5.15) |
| `server shutting down` | SIGINT, SIGTERM, SIGHUP, SIGBREAK | ngừng nhận kết nối (handshake mới → HTTP 403, A-296), báo `system:notice` bảo trì, flush lưu toàn bộ, `kicked SERVER_SHUTDOWN` (D-02, A-297) |

Mất mạng im lặng (không có gói FIN) được heartbeat engine.io phát hiện trong ≤ `pingInterval + pingTimeout` = 10 s, cộng 10 s grace → người khác thấy entity biến mất sau tối đa khoảng 20 s (TC-P1-MP-09). Hạn chế đã biết: khi đóng tab, gói DISCONNECT phát trong `pagehide` có thể không kịp gửi; khi đó server thấy `transport close` và áp dụng grace 10 s. Khi trang được khôi phục từ bfcache (`pageshow` với `persisted: true`), client gọi lại `socket.connect()`.

---

## 3. Quy ước

### 3.1 Đặt tên

- Event: `domain:action`, chữ thường, domain số ít (`entity`, `map`, `chat`, `player`, `world`, `time`, `session`, `system`); ngoại lệ có chủ đích là `kicked` và `error` (D-08, D-10). Hằng tên event ở `events.ts`: `C2S.MOVE_INPUT = 'move:input'`, `S2C.WORLD_SNAPSHOT = 'world:snapshot'`…
- Kiểu payload: `<Domain><Action>Payload` (ví dụ `ChatSendPayload`); tuple: `<Tên>Tuple`; zod schema: `<Kiểu>Schema` (ví dụ `ChatSendPayloadSchema`).
- Trường camelCase; mã lỗi, lý do kick, chủng tộc, role là chuỗi `UPPER_SNAKE_CASE`; `channel`, `kind`, `reason` của `map:enter` là chữ thường (`'map'`, `'info'`, `'portal'`).
- C→S cần kết quả thì dùng **Socket.IO acknowledgement**; S→C không bao giờ chờ ack của client.

### 3.2 Phong bì `Ack<T>`

```ts
// packages/shared/src/protocol/payloads.ts
export type AckOk<T extends object = Record<never, never>> = { ok: true } & T;
export interface AckErr { ok: false; code: ErrorCode; message?: string; retryAfterMs?: number }
export type Ack<T extends object = Record<never, never>> = AckOk<T> | AckErr;
export type AckCallback<T extends object = Record<never, never>> = (res: Ack<T>) => void;

// client: const res = await socket.timeout(ACK_TIMEOUT_MS).emitWithAck('chat:send', payload);
```

- Server gọi ack **đúng một lần** cho mỗi request. Nếu client không gửi kèm hàm ack, lỗi đi qua event `error` (D-08).
- Chỉ `map:ready` và `chat:send` có hàm ack ở cuối; mỗi event C→S có đúng 1 tham số payload. Hàm ở cuối của `move:input`/`time:ping` là tham số thừa → `INVALID_PAYLOAD` (tính vi phạm), trả qua chính hàm đó. Gói có hàm ack thì ack được gọi đúng một lần kể cả khi bị từ chối: event lạ → `{ ok: false, code: 'UNKNOWN_EVENT' }` (tính vi phạm); socket đã bị thay thế → `{ ok: false, code: 'INTERNAL' }` (không tính) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-201).
- Client: ack không về sau `ACK_TIMEOUT_MS` = 5000 ms → coi là thất bại, hiện "Không gửi được, thử lại"; không tự gửi lại (chat GĐ1 không idempotent).

### 3.3 `ErrorCode`

```ts
// packages/shared/src/protocol/codes.ts
export const ErrorCode = {
  // Handshake — connect_error.data.code
  PROTOCOL_MISMATCH: 'PROTOCOL_MISMATCH', AUTH_INVALID: 'AUTH_INVALID', AUTH_EXPIRED: 'AUTH_EXPIRED',
  ACCOUNT_BANNED: 'ACCOUNT_BANNED', MAINTENANCE: 'MAINTENANCE', CHARACTER_NOT_FOUND: 'CHARACTER_NOT_FOUND',
  SERVER_FULL: 'SERVER_FULL',
  // Dùng chung handshake + hành động
  RATE_LIMITED: 'RATE_LIMITED', INTERNAL: 'INTERNAL',
  // Hành động / vi phạm
  INVALID_PAYLOAD: 'INVALID_PAYLOAD', PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE', UNKNOWN_EVENT: 'UNKNOWN_EVENT',
  NOT_IN_GAME: 'NOT_IN_GAME', SEQ_INVALID: 'SEQ_INVALID', INPUT_OVER_BUDGET: 'INPUT_OVER_BUDGET',
  MAP_MISMATCH: 'MAP_MISMATCH',
  CHAT_EMPTY: 'CHAT_EMPTY', CHAT_TOO_LONG: 'CHAT_TOO_LONG', CHAT_MUTED: 'CHAT_MUTED',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];
export type HandshakeErrorCode = Extract<ErrorCode,
  'PROTOCOL_MISMATCH' | 'AUTH_INVALID' | 'AUTH_EXPIRED' | 'ACCOUNT_BANNED' | 'MAINTENANCE'
  | 'CHARACTER_NOT_FOUND' | 'SERVER_FULL' | 'RATE_LIMITED' | 'INTERNAL'>;
```

| Mã | Kênh trả về | Tính vi phạm | Khi nào |
|---|---|---|---|
| `PROTOCOL_MISMATCH` | connect_error | — | `protocolVersion` khác, hoặc `clientVersion` thấp hơn `MIN_CLIENT_VERSION` |
| `AUTH_INVALID` | connect_error | — | JWT thiếu/sai/thuật toán khác HS256, hoặc `sid` đã bị thu hồi |
| `AUTH_EXPIRED` | connect_error | — | JWT đúng chữ ký nhưng hết hạn |
| `ACCOUNT_BANNED` | connect_error | — | `accounts.status = BANNED` |
| `MAINTENANCE` | connect_error | — | `MAINTENANCE_MODE=true` và role ≠ `ADMIN` (D-14) |
| `CHARACTER_NOT_FOUND` | connect_error | — | nhân vật không tồn tại, đã xoá, hoặc thuộc tài khoản khác |
| `SERVER_FULL` | connect_error | — | mọi instance của map đều đầy và đã đạt `MAX_INSTANCES_PER_MAP` |
| `RATE_LIMITED` | connect_error, ack, `error` | Có (với event) | vượt ngưỡng §9; kèm `retryAfterMs` |
| `INTERNAL` | connect_error, ack, `error` | Không | lỗi không lường trước; chi tiết chỉ ở log server |
| `INVALID_PAYLOAD` | ack, `error` | Có | payload trượt zod |
| `PAYLOAD_TOO_LARGE` | chỉ log `protocol_violation` mức `warn` như §3.5 (transport bị đóng, §3.6) | Không (transport đóng; vòng lặp chặn bằng D-28) | message > 1024 byte |
| `UNKNOWN_EVENT` | `error` | Có | tên event ngoài 4 event C→S của GĐ1 |
| `NOT_IN_GAME` | ack, `error` | Có | event game khác `move:input`, `map:ready`, `time:ping` (ví dụ `chat:send`) gửi khi chưa ở trong map (`readyReceived = false`: chưa nhận `map:ready` cho `map:enter` gần nhất, gồm trước `map:ready` đầu tiên của kết nối và lúc đang `LOADING`; §3.4, D-29). `move:input` lúc đó bị bỏ lặng lẽ, không có mã này |
| `SEQ_INVALID` | `error` | Có | seq cũ hoặc trùng |
| `INPUT_OVER_BUDGET` | `error` | Có | `move:input` vượt ngân sách di chuyển liên tục quá `INPUT_OVER_BUDGET_GRACE_MS` = 2000 ms (D-35, §7.2); tràn hàng đợi input không có mã lỗi và không tính vi phạm |
| `MAP_MISMATCH` | ack | Không | `map:ready` không khớp `map:enter` gần nhất |
| `CHAT_EMPTY` | ack | Không | sau chuẩn hoá còn 0 ký tự |
| `CHAT_TOO_LONG` | ack | Không | sau chuẩn hoá > `CHAT_MAX_LEN` = 200 ký tự (D-11) |
| `CHAT_MUTED` | ack | Không | dự trữ cho cấm chat của moderator (GĐ8); GĐ1 không phát |

### 3.4 Validate bằng zod

Mọi payload C→S đi qua middleware `socket.use()` theo đúng thứ tự. Middleware **không bao giờ gọi `next()`**: qua đủ các bước thì chính middleware gọi handler, bước hỏng thì packet bị bỏ ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-200; `next(err)` làm socket server phát event `error` dành riêng, còn `next()` với event tên `error` do client gửi sẽ ném lỗi ở EventEmitter):

0. **Cổng tắt server**: server đang tắt (ARCHITECTURE.md mục 8.6) → bỏ gói; gói có hàm ack nhận `{ ok: false, code: 'INTERNAL' }`; không tính vi phạm, không gửi `error` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-296).
1. **Allowlist tên event** (`C2S_EVENTS`) → `UNKNOWN_EVENT` (kể cả tên không phải chuỗi; trường `event` của `error` cắt còn 32 ký tự, A-201).
2. **Cổng trạng thái** (D-29, D-36): khi chưa ở trong map, tức `readyReceived = false` (trước `map:ready` đầu tiên **của kết nối**, khi entity đang `LOADING` do chuyển map/respawn, hoặc khi server đã tự kích hoạt do hết `MAP_READY_TIMEOUT_MS` nhưng chưa nhận `map:ready`, §5.4):
   - `map:ready`, `time:ping` luôn đi tiếp;
   - `move:input` bị bỏ lặng lẽ ngay tại cổng: **không** tính vi phạm, **không** gửi `error`, không qua rate limit hay zod, không vào hàng đợi (≈ 10 gói còn trên đường lúc chuyển map, D-29);
   - mọi event game khác (GĐ1: `chat:send`) → `NOT_IN_GAME` (ack `{ ok: false, code: 'NOT_IN_GAME' }`, hoặc `error` khi thiếu hàm ack) và **tính vi phạm**.
3. **Rate limit** theo event (§9) → `RATE_LIMITED` (kiểm trước zod vì rẻ hơn).
4. **zod `safeParse`** với schema ở `packages/shared/src/protocol/schemas.ts` → `INVALID_PAYLOAD`. Log chỉ ghi `issues[0].path` và `issues[0].code`, không ghi nguyên payload.
5. **Luật nghiệp vụ** (seq, hàng đợi, chuẩn hoá chat) → `SEQ_INVALID`, `CHAT_*` (tràn hàng đợi input bị bỏ lặng lẽ, không có mã, D-35).
6. Handler chỉ dùng dữ liệu **đã parse** (object mới do zod tạo), không dùng tham số gốc.

Luật viết schema: object luôn `.strict()` (thừa khoá như `x`, `hp`, `__proto__`, `constructor` → hỏng, TC-P1-AC-01/03); số luôn `.int()` hoặc `.finite()` kèm `min`/`max` (loại `1e309` = Infinity, số thực, số âm); chuỗi luôn có `.max()` (hoặc độ dài cố định: `.uuid()`, `.length()`, regex có chặn trên như `{4,20}`), kể cả chuỗi còn được chuẩn hoá và kiểm độ dài lần nữa sau zod; luật này áp cho **mọi** payload client gửi lên, cả event socket lẫn body/params REST (mục 10); tuple zod 3 từ chối phần tử thừa; không dùng `z.any()`/`.passthrough()`. Client dùng cùng schema để kiểm trước khi gửi; payload S→C chỉ được client validate bằng zod khi `import.meta.env.DEV` (bắt lỗi server sớm, không tốn CPU ở production). Schema S→C của DEV (`S2C_DEV_SCHEMAS` trong `protocol/s2c-schemas.ts`) cố ý dễ dãi (`.passthrough()`, tuple `.rest()`, enum mở) để client cũ không vỡ khi server thêm trường (§13); sai dạng chỉ ghi log, không bỏ gói. Bằng chứng D-32 dùng schema chặt riêng `EntitySpawnPublicSchema`, `WorldSnapshotStrictSchema` (chỉ trong unit/integration test).

### 3.5 Đếm vi phạm và ngưỡng kick (D-08)

- Mỗi socket có `ViolationTracker` (vòng đệm thời điểm). Đủ `VIOLATION_KICK_COUNT` = 10 vi phạm trong `VIOLATION_WINDOW_MS` = 10 000 ms → `kicked { reason: 'PROTOCOL_VIOLATION' }`, ghi `audit_logs` (action `session.kick`, metadata `{ reason, counts }`), `socket.disconnect(true)`, lưu và gỡ entity ngay (không grace).
- Chống phạt oan khi mạng dồn gói: vi phạm `RATE_LIMITED` và `INPUT_OVER_BUDGET` của **cùng một event** chỉ tính tối đa 1 lần mỗi 1000 ms (gói vẫn bị bỏ như thường, chỉ bộ đếm vi phạm được gộp). Trần này **riêng cho từng mã** (D-35 tách hai lớp; `INPUT_OVER_BUDGET` có mốc `lastBudgetViolationAt` riêng, §7.2): trong cùng 1000 ms một event có thể bị tính 1 vi phạm `RATE_LIMITED` và 1 vi phạm `INPUT_OVER_BUDGET`. Ví dụ flood 1000 `move:input`/giây ngay sau ack `map:ready` với ngưỡng mặc định: `RATE_LIMITED` tính ở giây ≈ 0, 1, 2, 3, 4, 5; `INPUT_OVER_BUDGET` bắt đầu khoảng giây 2–3 (ngân sách cạn sau vài tick, rồi chuỗi vượt ngân sách phải kéo dài quá `INPUT_OVER_BUDGET_GRACE_MS`) và tính mỗi giây sau đó; vi phạm thứ 10 và `kicked PROTOCOL_VIOLATION` tới vào **khoảng giây 5–6** (NT1-28). Bị kick khoảng giây 9 nghĩa là đang cài nhầm thành trần chung. Với `INPUT_OVER_BUDGET`, mốc thời gian để gộp, để hãm event `error` của mã này (dòng dưới) và để tính số đếm trong audit khi kick là giờ của tick phát hiện vi phạm (cùng mốc với `lastBudgetViolationAt`, §7.2), không phải giờ callback hoãn chạy cuối tick: callback trễ một khoảng thay đổi theo tick, nên dùng giờ lúc chạy thì hai lần cách đúng 1000 ms theo tick có lúc bị gộp mất một lần và kick lùi sang khoảng giây 6,1. Vì vậy theo giờ thật, hai event `error` hay hai dòng log `protocol_violation` của mã này có thể cách nhau ít hơn 1000 ms, chênh tối đa bằng thời gian xử lý một tick. Các mã khác tính từng lần.
- Mỗi vi phạm được tính ghi đúng một dòng log pino mức `warn`: `{ msg: 'protocol_violation', code, socketId, accountId, characterId, event, suppressed }` (D-08), thêm `path`, `zodCode` với `INVALID_PAYLOAD`; `suppressed` = số lần cùng cặp (event, mã) bị gộp (không tính, không ghi log) kể từ dòng trước, nên flood 1000 gói/s chỉ thành tối đa 1 dòng/giây cho mỗi cặp mà không mất số đếm ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-202). `PAYLOAD_TOO_LARGE` (§3.6) ghi đúng log này (`event` có thể thiếu vì message không đọc được) nhưng **không** cộng vào `ViolationTracker`.
- Event `error` gửi về client tối đa 1 lần mỗi mã mỗi 1000 ms (`ERROR_EMIT_MIN_INTERVAL_MS`) để flood không bị khuếch đại thành flood ngược.
- Bộ đếm thuộc socket: kết nối mới bắt đầu lại từ 0; kẻ cố tình kết nối lại liên tục bị chặn bởi giới hạn kết nối (D-28).

### 3.6 Giới hạn kích thước payload

- `maxHttpBufferSize = SOCKET_MAX_PAYLOAD_BYTES = 1024` byte (D-08) áp dụng cho từng message engine.io (với polling: từng thân HTTP POST, có thể gộp nhiều packet).
- engine.io **không thể bỏ riêng** một message quá cỡ: WebSocket bị đóng với mã 1009 (polling trả HTTP 413). Server nhận `disconnect` lý do `transport error`/`transport close`, ghi log có cấu trúc `{ msg: 'protocol_violation', code: 'PAYLOAD_TOO_LARGE', socketId, accountId, characterId }` mức `warn` khi nhận diện được (chỉ với websocket: lý do `transport error` mang mã đóng 1009, hoặc với engine.io 6.6 chỉ còn chuỗi "Max payload size exceeded"; polling trả 413 không phân biệt được với mất mạng thường, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-213, A-236) (không cộng vào bộ đếm vi phạm: transport đã đóng và bộ đếm thuộc socket, §3.3, §3.5), entity sang `LINKDEAD` như mất mạng thường; vòng lặp kết nối lại rồi gửi quá cỡ bị chặn bởi giới hạn kết nối D-28 (TC-P1-AC-04).

| Event C→S | Kích thước hợp lệ lớn nhất (cả khung `42/game,[…]`) | Ghi chú |
|---|---|---|
| CONNECT (`auth`) | ≈ 450 B | JWT ≈ 250–300 ký tự |
| `move:input` | ≈ 40 B | `42/game,["move:input",[4294967295,127]]` |
| `map:ready` | ≈ 110 B | `mapId`, `instanceId` ≤ 32 + 37 ký tự |
| `chat:send` | ≈ 860 B | 200 ký tự × tối đa 4 byte UTF-8 + khung (59 B với ackId 10 chữ số); ký tự điều khiển và surrogate lẻ bị JSON mã hoá 6 byte (`\u0000`, `\ud800`) nên payload rác chạm 1 KB rất nhanh; `normalizeChatText` bỏ cả hai loại (mục 11.4) nên tin mà client cho gửi tối đa 4 byte mỗi code point. Server không khởi động nếu `CHAT_MAX_LEN` × 4 + 64 > `SOCKET_MAX_PAYLOAD_BYTES` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-352) |
| `time:ping` | ≈ 50 B | |

---

## 4. Hằng số & kiểu cơ bản

Giá trị mặc định nằm trong `@dw/shared`. Các giá trị đánh dấu `env` được server đọc lại từ biến môi trường cùng tên (D-17); client nhận giá trị thực qua `session:welcome`. Hằng số vật lý **không** cấu hình bằng env vì client phải dùng y hệt.

```ts
// packages/shared/src/constants/game.ts — tick, vật lý, thế giới
export const TICK_RATE = 20;                 // Hz
export const TICK_MS = 50;
export const TICK_SEC = 0.05;                // dt cố định ở cả client và server
export const TILE_SIZE = 32;                 // px; đơn vị thế giới = pixel
export const PLAYER_HITBOX_W = 20;           // px; gốc = giữa đáy chân
export const PLAYER_HITBOX_H = 44;
export const GRAVITY = 1800;                 // px/s²
export const RUN_SPEED = 220;                // px/s
export const WALK_SPEED = 110;
export const JUMP_VELOCITY = 620;            // đỉnh nhảy 106.75 px ≈ 3.3 tile (tích phân hình thang, ARCHITECTURE.md mục 9.6)
export const MAX_FALL_SPEED = 900;
export const AIR_ACCEL = 1400;               // px/s², điều khiển ngang trên không
export const COYOTE_TIME_MS = 100;  export const COYOTE_TICKS = 2;
export const JUMP_BUFFER_MS = 100;  export const JUMP_BUFFER_TICKS = 2;
export const MAP_READY_TIMEOUT_MS = 15_000;
export const PORTAL_COOLDOWN_MS = 1_000;
export const MAP_INSTANCE_CAPACITY = 50;     // env
export const AUTOSAVE_INTERVAL_MS = 10_000;  // env (D-02)

export const Buttons = { LEFT: 1, RIGHT: 2, JUMP: 4, WALK: 8, UP: 16, DOWN: 32, ATTACK: 64 } as const; // UP/DOWN/ATTACK dự trữ
export const BUTTONS_MAX = 127;
export const BUTTONS_PHASE1_MASK = Buttons.LEFT | Buttons.RIGHT | Buttons.JUMP | Buttons.WALK; // 15

export const AnimId = { IDLE: 0, WALK: 1, RUN: 2, JUMP: 3, FALL: 4, ATTACK: 5, SKILL: 6, HURT: 7, DIE: 8, REVIVE: 9 } as const;
export type AnimId = (typeof AnimId)[keyof typeof AnimId];   // GĐ1 chỉ dùng 0..4, server suy ra bằng deriveAnim(state)

export const EntityFlags = { FACING_LEFT: 1, GROUNDED: 2, LINKDEAD: 4 } as const;

// packages/shared/src/constants/net.ts — giao thức, rate limit, AOI
export const PROTOCOL_VERSION = 1;
export const SOCKET_NAMESPACE = '/game';
export const SOCKET_PATH = '/socket.io';
export const SOCKET_MAX_PAYLOAD_BYTES = 1024;      // env (D-08)
export const SNAPSHOT_EVERY_N_TICKS = 1;           // env (D-09): 20 snapshot/s
export const SNAPSHOT_KEYFRAME_TICKS = 20;         // mỗi entity gửi lại ≥ 1 lần/s
export const INTERP_DELAY_MS = 100;                // = 2 tick (D-01)
export const PING_INTERVAL_MS = 2_000;             // chu kỳ time:ping
export const CLOCK_SYNC_SAMPLES = 10;
export const INPUT_MAX_PER_SEC = 30;               // env (D-08)
export const INPUT_BUCKET_CAPACITY = 60;           // D-35: sức chứa token bucket chống spam; INPUT_MAX_PER_SEC là tốc độ nạp
export const INPUT_QUEUE_MAX = 20;                 // D-35: 1 s input; tràn thì bỏ input cũ nhất, không error, không vi phạm
export const MAX_INPUTS_PER_TICK = 3;
export const INPUT_BUDGET_MAX = 25;                // D-35: ngân sách thời gian di chuyển (số bước)
export const INPUT_BUDGET_START = 5;               // D-35: ngân sách khi vào map
export const INPUT_STALL_MAX_TICKS = 10;           // D-35: thiếu input thì không step tối đa 10 tick (500 ms), sau đó bước trung tính
export const INPUT_OVER_BUDGET_GRACE_MS = 2_000;   // D-35: vượt ngân sách liên tục quá 2 s → vi phạm INPUT_OVER_BUDGET
export const INPUT_OVER_BUDGET_GAP_MS = 1_000;     // chuỗi vượt ngân sách đứt khi 1 s không có input nào bị bỏ vì ngân sách (§7.2)
export const INPUT_SEQ_MAX = 4_294_967_295;        // uint32; seq chỉ cần tăng ngặt, không giới hạn bước nhảy (§7.1)
export const CLIENT_MAX_STEPS_PER_FRAME = 4;
export const RECONCILE_IGNORE_PX = 0.5;
export const RECONCILE_SNAP_PX = 64;
export const RECONCILE_SMOOTH_MS = 100;
export const RECONNECT_GRACE_MS = 10_000;          // env (D-10)
export const RECONNECT_DELAY_MS = 1_000;           // RATE_LIMITED không kèm retryAfterMs: chờ 1 s + 0–500 ms (§2.3)
export const RECONNECT_GRACE_SLOTS_MS = [1_000, 3_000, 5_500, 8_000] as const; // D-55: lần n = 0..3 lúc max(bây giờ, t0 + mốc n + r × 500) (§1.4)
export const RECONNECT_SLOT_JITTER_MS = 500;       // D-55: lệch chỉ lên trên của mỗi mốc: 1–1,5; 3–3,5; 5,5–6; 8–8,5 s
export const RECONNECT_OPEN_TIMEOUT_MS = 3_000;    // D-55: hạn mở engine của lần thử theo mốc; lần khác 10 s (§1.4)
export const RECONNECT_DELAY_MAX_MS = 12_000;      // D-55: lần n ≥ 4 chờ 12–15 s sau lần hỏng; ≤ 8 lần trong mọi cửa sổ 60 s (D-28)
export const RECONNECT_RANDOMIZATION_FACTOR = 0.25; // D-55: lần n ≥ 4 × (1 + r × 0.25), r ∈ [0, 1), chỉ lệch lên (A-216)
export const VIOLATION_KICK_COUNT = 10;            // env
export const VIOLATION_WINDOW_MS = 10_000;         // env
export const ERROR_EMIT_MIN_INTERVAL_MS = 1_000;
export const ACK_TIMEOUT_MS = 5_000;
export const CHAT_MAX_LEN = 200;                   // env (D-11) 1–200 = CHAT_RAW_MAX_LEN / 2 (A-352), đếm theo code point sau chuẩn hoá
export const CHAT_RAW_MAX_LEN = 400;               // giới hạn thô (UTF-16 code unit) trong zod
export const CHAT_RATE_COUNT = 5;                  // env (D-11)
export const CHAT_RATE_WINDOW_MS = 10_000;         // env (D-11)
export const AOI_RADIUS_X = 1000;                  // env (D-09): vào tầm khi |dx| ≤ 1000 và |dy| ≤ 700
export const AOI_RADIUS_Y = 700;                   // env
export const AOI_HYSTERESIS_PX = 200;              // env: ra tầm khi |dx| > 1200 hoặc |dy| > 900
export const AOI_CELL_SIZE = 512;
export const MAP_READY_BURST = 2;                  // sức chứa token bucket map:ready của server (§9)
export const MAP_READY_PER_SEC = 2;                // số token nạp mỗi giây
export const TIME_PING_BURST = 3;                  // sức chứa bucket time:ping của server = số ping client gửi dồn sau session:welcome (§5.6, §9)
export const TIME_PING_PER_SEC = 1;                // số token nạp mỗi giây
export const PING_BURST_GAP_MS = 300;              // khoảng cách giữa TIME_PING_BURST ping đầu sau session:welcome (§5.6)
export const PING_MEDIAN_SAMPLES = 5;              // pingMs = trung vị rtt của 5 mẫu thật gần nhất (§7.3)
export const CLOCK_SAMPLE_MAX_RTT_MS = 10_000;     // rtt < 0 hoặc > 10 s → bỏ mẫu (§7.3)
export const RENDER_TICK_MAX_AHEAD = 2;            // chọn mẫu pong cho đích, xét lúc có sự kiện: đích > tick snapshot mới nhất + 2 → mẫu mới nhất (§7.4)
export const RENDER_TICK_MAX_BEHIND = 4;           // chọn mẫu pong cho đích, xét lúc có sự kiện: đích < tick snapshot mới nhất − 4 → mẫu mới nhất (§7.4)
export const RENDER_CLOCK_FLOOR_TICKS = 0.5;       // D-54: sàn, tick vẽ ≤ snapshot mới nhất − 0,5 → mẫu D-49 ≥ 1,5 × 50 = 75 ms (§7.4)
export const RENDER_CLOCK_BRAKE_TICKS = 0.7;       // D-54: còn ≤ 0,7 tick dữ liệu (snapshot kế trễ 15 ms so với hạn) thì hãm
export const RENDER_CLOCK_BRAKE_RATE = 0.5;        // D-54: tốc độ khi hãm; chạm sàn 35 ms sau hạn, nghẽn ≥ 35 ms thì tick vẽ đi đúng 25 ms
export const RENDER_CLOCK_CEIL_TICKS = 2.5;        // D-54: trần áp lúc ghi nhận snapshot, tick vẽ ≥ tick − 2,5 → mẫu D-49 ≤ 125 ms
export const RENDER_CLOCK_CATCHUP_RATE = 1.5;      // D-54: tốc độ khi tick vẽ chậm hơn đích; trễ λ ms bù xong trong 2λ ms
export const RENDER_CLOCK_SLOWDOWN_RATE = 0.5;     // D-54: tốc độ khi tick vẽ nhanh hơn đích (đích lùi lúc đổi mẫu pong)
export const RENDER_CLOCK_TRUST_TICKS = 4;         // D-54: |đích − tick vẽ| > 4 tick → bỏ qua đích, tốc độ 1 trong dải sàn–trần
export const RENDER_CLOCK_ANCHOR_MARGIN_TICKS = 0.1; // D-54: neo lần đầu sau reset: kẹp đích vào [tick − 2,4; tick − 1,5]

// packages/shared/src/protocol/payloads.ts — kiểu dùng chung
export type Race = 'HUMAN' | 'SPIRIT' | 'BLOOD';
export type AccountRole = 'PLAYER' | 'MODERATOR' | 'GM' | 'ADMIN';
export type Gender = 'MALE' | 'FEMALE';          // nhãn UI "Nam"/"Nữ"; chỉ là ngoại hình, không ảnh hưởng chỉ số (D-40)
export interface Appearance { gender: Gender; hairStyle: number; hairColor: number; outfitColor: number } // gender bắt buộc; 0..3, 0..3, 0..2
export type Facing = 'left' | 'right';
```

Biến môi trường riêng của giao thức (ngoài danh sách D-17), có mặc định dev: `MIN_CLIENT_VERSION=0.1.0`, `MAX_INSTANCES_PER_MAP=10`, `SOCKET_PING_INTERVAL_MS=5000`, `SOCKET_PING_TIMEOUT_MS=5000`, `IDLE_TIMEOUT_MS=1800000`, `RL_CHAR_DELETE_PER_HOUR=10`, `RL_STATUS_PER_MIN_PER_IP=60`, `RL_API_PER_MIN_PER_IP=300`. Bảng biến môi trường đầy đủ ở [ARCHITECTURE.md](ARCHITECTURE.md).

---

## 5. Danh mục event GĐ1

### 5.1 Bảng tóm tắt

| # | Event | Chiều | Ack | Khi nào / tần suất | Rate limit server | Trạng thái nhận |
|---|---|---|---|---|---|---|
| 1 | `move:input` | C→S | không | mỗi bước 50 ms khi `ACTIVE` (20/s) | token bucket 60, nạp 30/s (D-35) | `ACTIVE` |
| 2 | `map:ready` | C→S | có | sau mỗi `map:enter` | 2/s | `LOADING`, `ACTIVE` |
| 3 | `chat:send` | C→S | có | khi người chơi gửi | 5/10 s (D-11) | `ACTIVE` |
| 4 | `time:ping` | C→S | không (đáp `time:pong`) | 3 lần lúc đầu rồi mỗi 2 s | 1/s, burst 3 | mọi trạng thái |
| 5 | `session:welcome` | S→C | — | 1 lần mỗi kết nối, luôn là event đầu tiên | — | — |
| 6 | `map:enter` | S→C | — | login, portal, respawn, resume | — | — |
| 7 | `entity:spawn` | S→C | — | entity vào AOI; sau `map:ready` | — | — |
| 8 | `entity:despawn` | S→C | — | entity ra AOI / rời map / bị gỡ | — | — |
| 9 | `entity:update` | S→C | — | đổi tên/cấp hiển thị | — | — |
| 10 | `world:snapshot` | S→C | — | mỗi `SNAPSHOT_EVERY_N_TICKS` tick (20/s) | — | — |
| 11 | `player:stats` | S→C | — | sau `map:ready` và khi chỉ số đổi | — | — |
| 12 | `chat:message` | S→C | — | mỗi tin hợp lệ trong instance | — | — |
| 13 | `system:notice` | S→C | — | thông báo hệ thống | — | — |
| 14 | `kicked` | S→C | — | ngay trước khi server ngắt | — | — |
| 15 | `error` | S→C | — | vi phạm / lỗi của event không có ack | — | — |
| 16 | `time:pong` | S→C | — | trả lời mỗi `time:ping` | — | — |

### 5.2 Kiểu Socket.IO có định kiểu

```ts
// packages/shared/src/protocol/events.ts
export const C2S = { MOVE_INPUT: 'move:input', MAP_READY: 'map:ready', CHAT_SEND: 'chat:send', TIME_PING: 'time:ping' } as const;
export const S2C = {
  SESSION_WELCOME: 'session:welcome', MAP_ENTER: 'map:enter', ENTITY_SPAWN: 'entity:spawn',
  ENTITY_DESPAWN: 'entity:despawn', ENTITY_UPDATE: 'entity:update', WORLD_SNAPSHOT: 'world:snapshot',
  PLAYER_STATS: 'player:stats', CHAT_MESSAGE: 'chat:message', SYSTEM_NOTICE: 'system:notice',
  KICKED: 'kicked', ERROR: 'error', TIME_PONG: 'time:pong',
} as const;
export const C2S_EVENTS: ReadonlySet<string> = new Set(Object.values(C2S));

export interface ClientToServerEvents {
  'move:input': (input: MoveInput) => void;
  'map:ready': (payload: MapReadyPayload, ack: AckCallback) => void;
  'chat:send': (payload: ChatSendPayload, ack: AckCallback) => void;
  'time:ping': (payload: TimePingPayload) => void;
}
export interface ServerToClientEvents {
  'session:welcome': (p: SessionWelcomePayload) => void;
  'map:enter': (p: MapEnterPayload) => void;
  'entity:spawn': (p: EntitySpawnPayload) => void;
  'entity:despawn': (p: EntityDespawnPayload) => void;
  'entity:update': (p: EntityUpdatePayload) => void;
  'world:snapshot': (s: WorldSnapshot) => void;
  'player:stats': (p: PlayerStatsPayload) => void;
  'chat:message': (p: ChatMessagePayload) => void;
  'system:notice': (p: SystemNoticePayload) => void;
  'kicked': (p: KickedPayload) => void;
  'error': (p: ErrorPayload) => void;
  'time:pong': (p: TimePongPayload) => void;
}
export interface SocketData { accountId: string; sid: string; role: AccountRole; characterId: string; eid: number; ip: string; connectedAt: number }
```

### 5.3 `move:input` (C→S)

- **Khi nào / tần suất:** mỗi bước mô phỏng cố định 50 ms của client khi trạng thái `ACTIVE` (đã nhận ack `map:ready`), kể cả khi không bấm gì hoặc đang gõ chat (`buttons = 0`). Ngừng gửi từ lúc nhận `map:enter` tới khi `map:ready` được ack `{ ok: true }` (D-29); ngừng khi tab ẩn (vòng lặp chạy theo `requestAnimationFrame`).
- **Rate limit (lớp 1 của D-35):** token bucket mỗi socket, sức chứa `INPUT_BUCKET_CAPACITY` = 60, nạp `INPUT_MAX_PER_SEC` = 30 token/s; hết token thì bỏ input, `RATE_LIMITED`. Hàng đợi tối đa `INPUT_QUEUE_MAX` = 20; tràn thì bỏ input cũ nhất, không `error`, không vi phạm (§7.2).
- **Xử lý server:** kiểm seq (§7.1) → mask nút `buttons & BUTTONS_PHASE1_MASK` → đưa vào hàng đợi; mô phỏng chỉ diễn ra trong tick (§7.2). Không có trường nào khác: tuple 3 phần tử trở lên (ví dụ kèm `x`, `y`) là `INVALID_PAYLOAD` (TC-P1-AC-01).
- **Lỗi (qua `error`, đều tính vi phạm):** `RATE_LIMITED`, `INVALID_PAYLOAD`, `SEQ_INVALID`, `INPUT_OVER_BUDGET` (chỉ khi vượt ngân sách liên tục quá 2 s, §7.2). Khi chưa ở trong map (`readyReceived = false`, §3.4), input bị bỏ lặng lẽ: không mã lỗi, không `error`, không vi phạm (D-29, §3.4).

```ts
export type MoveInput = [seq: number, buttons: number];
export const MoveInputSchema = z.tuple([
  z.number().int().min(1).max(INPUT_SEQ_MAX),   // seq uint32 ≥ 1
  z.number().int().min(0).max(BUTTONS_MAX),     // bitmask 0..127
]);
// Ví dụ JSON: [1532, 6]   → seq 1532, RIGHT + JUMP
```

### 5.4 `map:ready` (C→S, ack)

- **Khi nào:** sau mỗi `map:enter`, khi client đã tải xong asset map, dựng scene, đặt nhân vật ở `spawn`. Với `reason: 'resume'` mà scene đúng map/instance còn nguyên thì gửi ngay.
- **Rate limit:** token bucket dung lượng 2, nạp 2 token/s.
- **Xử lý server:** `mapId`/`instanceId` không khớp `map:enter` gần nhất → ack `MAP_MISMATCH`, không tính vi phạm. Khớp và entity chưa `ACTIVE` (đang `LOADING`, hoặc đang `LINKDEAD` sau khi được gắn socket mới khi resume hay đăng nhập đè cùng nhân vật, §7.1) → kích hoạt ngay trong handler: `lifecycle = 'ACTIVE'`, tắt cờ `LINKDEAD`, socket hiện tại join room `map:{mapId}:{instanceNo}`, xoá `view.aoi`/`view.lastSent`, bật `activationPending`, đặt `readyReceived = true`, rồi ack `{ ok: true }`. Ở bước gửi (4b) của tick kế tiếp ([ARCHITECTURE.md](ARCHITECTURE.md) mục 8.2), người này nhận `entity:spawn` toàn bộ AOI, rồi `player:stats`, rồi `system:notice` của thông báo đang hiệu lực (chỉ ở lần kích hoạt đầu tiên của kết nối có `resumed: false`), rồi `world:snapshot`; những người xung quanh chưa thấy người này nhận `entity:spawn` của người này ở cùng bước. Khớp và entity đã `ACTIVE` (server đã tự kích hoạt sau `MAP_READY_TIMEOUT_MS`, hoặc gửi trùng) → đặt `readyReceived = true`, ack `{ ok: true }`, không làm gì thêm. Server tự kích hoạt (bước 1 của tick) làm như nhánh kích hoạt nhưng giữ `readyReceived = false` cho tới khi `map:ready` tới. Mỗi lần gửi `map:enter`, server đặt `readyReceived = false` và `mapEnterSentAt = now`. Client **không** chọn được map/room: hai trường chỉ để xác nhận (TC-P1-AC-12).
- **Lỗi:** `MAP_MISMATCH`, `RATE_LIMITED`, `INVALID_PAYLOAD`.

```ts
export interface MapReadyPayload { mapId: string; instanceId: string }
export const MapReadyPayloadSchema = z.object({
  mapId: z.string().regex(/^[a-z0-9_]{1,32}$/),
  instanceId: z.string().regex(/^[a-z0-9_]{1,32}:[1-9]\d{0,3}$/),
}).strict();
// Ví dụ JSON: { "mapId": "dawn_village", "instanceId": "dawn_village:1" }  → ack { "ok": true }
```

### 5.5 `chat:send` (C→S, ack)

- **Khi nào:** người chơi bấm Enter/nút gửi (`chat-input`, `chat-send`). Client chuẩn hoá bằng cùng hàm `normalizeChatText` và chặn trước khi gửi nếu rỗng, quá 200 ký tự hoặc đã hết hạn mức (hiện đếm ngược).
- **Rate limit:** ≤ `CHAT_RATE_COUNT` = 5 tin trong cửa sổ trượt `CHAT_RATE_WINDOW_MS` = 10 s (D-11): chỉ lần được phép mới ghi mốc, lần bị từ chối không kéo dài thời gian chờ; mốc cũ đúng 10 000 ms đã hết hạn; `retryAfterMs` = mốc cũ nhất + 10 000 − now, làm tròn lên, tối thiểu 1 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-291). Bị giới hạn thì server chỉ trả ack `RATE_LIMITED` (hoặc `error` khi thiếu hàm ack), không gửi `system:notice`; client tự hiện thông báo đếm ngược (A-292). Bộ đếm gắn với PlayerEntity nên không reset khi reconnect/resume; vì mỗi tài khoản chỉ 1 socket (D-10), điều này tương đương "mỗi socket". Rate limit chạy trước zod (§3.4) nên mọi lần gửi đã qua cổng trạng thái đều tính vào hạn mức (kể cả rỗng hoặc sai schema), không spam miễn phí được.
- **Xử lý server:** chưa ở trong map (`readyReceived = false`, §3.4) → ack `{ ok: false, code: 'NOT_IN_GAME' }` và tính vi phạm (D-29); client không gửi chat trong lúc chuyển map (ô `chat-input` vẫn giữ chữ đang gõ). Chuẩn hoá (§11.4) → `CHAT_EMPTY` / `CHAT_TOO_LONG` → phát `chat:message` tới **cả instance** (room `map:{mapId}:{instanceNo}`, không giới hạn AOI), gồm cả người gửi; danh tính `from` lấy từ phiên socket, không từ payload (TC-P1-CHAT-06). Không lưu lịch sử (D-11); log `chat.send` mức `info` chỉ ghi `{ event: 'chat:send', characterId, len }` (`len` = số code point sau chuẩn hoá), không ghi nội dung. Server không escape HTML: `text` là chuỗi đã chuẩn hoá, client hiển thị dạng text thuần (A-293). Tin phát thành công cập nhật mốc hoạt động của `IDLE_TIMEOUT` (§5.15); tin bị từ chối không tính. Người gửi nhận `chat:message` của chính mình trước ack `{ ok: true }`. Client chỉ hiển thị tin khi nhận `chat:message` nên tin của mình xuất hiện đúng 1 lần.
- **Lỗi:** `NOT_IN_GAME`, `RATE_LIMITED` (+ `retryAfterMs`), `INVALID_PAYLOAD`, `CHAT_EMPTY`, `CHAT_TOO_LONG`, `INTERNAL` (server đang tắt, socket đã bị thay thế).

```ts
export interface ChatSendPayload { channel: 'map'; text: string }
export const ChatSendPayloadSchema = z.object({
  channel: z.literal('map'),                    // GĐ6 mở rộng: 'world' | 'private' | 'party' | 'guild'
  text: z.string().max(CHAT_RAW_MAX_LEN),       // giới hạn thô; độ dài thật kiểm sau chuẩn hoá
}).strict();
// Ví dụ JSON: { "channel": "map", "text": "Chào cả làng!" }  → ack { "ok": true }
```

### 5.6 `time:ping` (C→S)

- **Khi nào:** ngay sau `session:welcome` gửi `TIME_PING_BURST` = 3 ping cách nhau `PING_BURST_GAP_MS` = 300 ms (đồng bộ nhanh), sau đó mỗi `PING_INTERVAL_MS` = 2000 ms tính từ ping cuối của đợt dồn, ở mọi trạng thái (cả `LOADING`).
- **Rate limit:** token bucket dung lượng `TIME_PING_BURST` = 3, nạp `TIME_PING_PER_SEC` = 1 token/s (cùng hằng với đợt dồn của client).
- **Xử lý server:** trả `time:pong` **ngay trong handler** (không chờ tick): `clientTime` nguyên vẹn, `serverTime = Date.now()`, `tick` hiện tại dạng số thực. `clientTime` chỉ được phản hồi, không dùng cho bất cứ tính toán nào ở server (TC-P1-AC-09).
- **Lỗi:** `RATE_LIMITED`, `INVALID_PAYLOAD`.

```ts
export interface TimePingPayload { clientTime: number }        // performance.now() của client, ms
export const TimePingPayloadSchema = z.object({
  clientTime: z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),
}).strict();
// Ví dụ JSON: { "clientTime": 183245.7 }
```

### 5.7 `session:welcome` (S→C)

- **Khi nào:** event đầu tiên sau mỗi kết nối thành công (login, reconnect, đăng nhập đè).
- **Client xử lý:** xoá toàn bộ entity registry và buffer pending input của kết nối cũ, đặt `nextSeq = 1`, khởi tạo lại đồng hồ (tiến trình server có thể đã khởi động lại nên tick bắt đầu lại từ 0), lưu `you.eid`, áp dụng `limits` cho UI chat.

```ts
export interface SessionWelcomePayload {
  protocolVersion: number;
  serverTime: number;           // epoch ms lúc tạo message
  tick: number;                 // tick hiện tại dạng số thực, cùng nghĩa với time:pong.tick
  tickRate: number;             // 20
  snapshotEveryNTicks: number;  // giá trị env thực tế
  resumed: boolean;             // true: gắn lại entity cũ còn trong RAM (reconnect hoặc đăng nhập đè cùng nhân vật, A-287)
  you: { eid: number; characterId: string; name: string; race: Race; level: number; appearance: Appearance };
  limits?: { chatMaxLen: number; chatRateCount: number; chatRateWindowMs: number; inputMaxPerSec: number };
}
// { "protocolVersion": 1, "serverTime": 1795770000123, "tick": 48211.46, "tickRate": 20, "snapshotEveryNTicks": 1,
//   "resumed": false, "you": { "eid": 17, "characterId": "5b0c…", "name": "Lâm_Phong", "race": "HUMAN", "level": 1,
//   "appearance": { "gender": "MALE", "hairStyle": 1, "hairColor": 2, "outfitColor": 0 } },
//   "limits": { "chatMaxLen": 200, "chatRateCount": 5, "chatRateWindowMs": 10000, "inputMaxPerSec": 30 } }
```

### 5.8 `map:enter` (S→C)

- **Khi nào:** sau `session:welcome` (`login` hoặc `resume`), khi server phát hiện chạm portal (`portal`), khi rơi khỏi đáy map hoặc hồi sinh (`respawn`, cùng map thì `mapId` giữ nguyên; rơi khỏi đáy map thì vẫn ở khu đang ở, D-38).
- **Client xử lý:** ngừng gửi `move:input` và `chat:send` cho tới khi `map:ready` được ack `{ ok: true }` (D-29), fade-out 300 ms (bỏ qua khi `resume` và scene còn đúng map), xoá entity khác và buffer pending, đặt nhân vật tại `spawn` (`vx = vy = 0`), tải phần asset còn thiếu theo `map-asset-manifest.ts`, so `mapVersion` với thuộc tính `version` của file `.tmj` đã bundle → lệch thì tải lại trang (client cũ), dựng scene, gửi `map:ready`; fade-in sau `world:snapshot` đầu tiên. Sau khi nhận `map:enter`, client nhận và lưu vào registry mọi `entity:spawn`, `entity:despawn`, `player:stats` và `world:snapshot` tới sau đó (kể cả khi scene chưa dựng xong hoặc ack `map:ready` chưa về) rồi áp dụng khi scene sẵn sàng; không chờ promise ack, vì với polling, ack và các event sau có thể tới trong cùng một payload và được dispatch trước khi `await emitWithAck('map:ready')` chạy tiếp. Riêng `move:input` và `chat:send` chỉ gửi lại sau khi ack `{ ok: true }` về (D-29).

```ts
export interface MapEnterPayload {
  mapId: string;                // 'dawn_village' | 'windy_meadow' ở GĐ1
  instanceId: string;           // '{mapId}:{instanceNo}', room tương ứng 'map:' + instanceId
  mapVersion: number;           // thuộc tính map 'version' (int) trong Tiled
  spawn: { x: number; y: number; facing: Facing };
  reason: 'login' | 'portal' | 'respawn' | 'resume';
}
// { "mapId": "windy_meadow", "instanceId": "windy_meadow:1", "mapVersion": 3,
//   "spawn": { "x": 96, "y": 640, "facing": "right" }, "reason": "portal" }
```

### 5.9 `entity:spawn` (S→C)

- **Khi nào:** gộp theo tick: entity vào AOI của người nhận (|dx| ≤ 1000 và |dy| ≤ 700, D-09); toàn bộ AOI ở bước gửi của tick kế tiếp sau khi người nhận được kích hoạt (`map:ready` hoặc hết `MAP_READY_TIMEOUT_MS`, §5.4); người chơi mới vào map gửi tới những người có họ trong AOI. Luôn gửi **trước** `world:snapshot` của cùng tick.
- **Nội dung:** chỉ trường công khai (D-32): `eid` runtime (số nguyên dương tăng dần trong một tiến trình, không tái sử dụng, giữ nguyên khi resume), không UUID, email, `accountId` hay `characterId` của người khác. Server không bao giờ gửi chính người nhận trong `entity:spawn`/`entity:despawn`/`snapshot.entities`.
- **Client xử lý:** tạo (hoặc thay thế nếu trùng `eid`) `PlayerView` có nameplate tên + cấp; khởi tạo buffer nội suy với mẫu tại `tick`.

```ts
export interface EntitySpawn {
  eid: number; kind: 'player'; name: string; race: Race; level: number; appearance: Appearance;
  x: number; y: number; anim: AnimId; flags: number;     // x, y số nguyên
}
export interface EntitySpawnPayload { tick: number; entities: EntitySpawn[] }
// { "tick": 48212, "entities": [ { "eid": 7, "kind": "player", "name": "Mây_Bạc", "race": "SPIRIT", "level": 3,
//   "appearance": { "gender": "FEMALE", "hairStyle": 2, "hairColor": 1, "outfitColor": 2 }, "x": 1610, "y": 576, "anim": 0, "flags": 3 } ] }
```

### 5.10 `entity:despawn` (S→C)

- **Khi nào:** entity ra khỏi AOI (|dx| > 1200 hoặc |dy| > 900, có hysteresis, D-09), rời map (portal, respawn), bị gỡ (đăng xuất, hết grace, bị kick). Entity `LINKDEAD` **không** bị despawn, chỉ bật cờ `LINKDEAD` trong snapshot.
- **Client xử lý:** gỡ ngay sprite và buffer nội suy (không trì hoãn theo độ trễ nội suy).

```ts
export interface EntityDespawnPayload { eids: number[] }
// { "eids": [7, 12] }
```

### 5.11 `entity:update` (S→C)

- **Khi nào:** metadata hiển thị trên đầu thay đổi. GĐ1: cấp thay đổi qua công cụ dev (D-16); `name` dự trữ (GĐ1 chưa có đổi tên). Gửi tới mọi người có `eid` trong AOI **và** chủ nhân (để nameplate của mình cập nhật).

```ts
export interface EntityUpdatePayload { eid: number; level?: number; name?: string }   // có ít nhất một trường
// { "eid": 17, "level": 5 }
```

### 5.12 `world:snapshot` (S→C)

- **Khi nào:** mỗi `SNAPSHOT_EVERY_N_TICKS` tick tới mọi người chơi `ACTIVE`, **kể cả khi `entities` rỗng** (vì `ackSeq` và `self` cần cho reconciliation). Không gửi cho người đang `LOADING`. Định dạng và thuật toán delta ở §6.

```ts
export type SelfTuple = [x: number, y: number, vx: number, vy: number, flags: number];   // 2 chữ số thập phân
export type EntityTuple = [eid: number, x: number, y: number, anim: number, flags: number]; // số nguyên
export type WorldSnapshot = [tick: number, ackSeq: number, self: SelfTuple, entities: EntityTuple[]];
// [48213, 1532, [1520.5, 576, 220, 0, 2], [[7, 1610, 576, 2, 2], [12, 980, 448, 3, 1]]]
```

### 5.13 `player:stats` (S→C)

- **Khi nào:** ở bước gửi của tick kế tiếp sau khi người chơi được kích hoạt ở mỗi map (`map:ready` hoặc hết `MAP_READY_TIMEOUT_MS`), ngay sau `entity:spawn` (§5.4) và mỗi khi chỉ số đổi (GĐ1: `POST /api/dev/characters/:id/stats`, D-16). Chỉ gửi cho chủ nhân. HUD (`hud-hp-bar`, `hud-ki-bar`, `hud-exp-bar`) chỉ hiển thị dữ liệu từ event này.
- **Ý nghĩa EXP:** `exp` là EXP tích luỹ ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-05); `expToNext` là tổng EXP tích luỹ cần để đạt cấp `level + 1`, tức `expThreshold(level + 1)` của bảng EXP tạm dùng chung trong `@dw/shared` (`config/progression.ts`, D-37), cùng gốc với `exp`. Thanh `hud-exp-bar` = `(exp − expThreshold(level)) / (expToNext − expThreshold(level))`, kẹp trong 0..1. Ở cấp cao nhất của bảng không còn cấp sau: server gửi `expToNext = exp`, client hiển thị thanh đầy.

```ts
export interface PlayerStatsPayload {
  hp: number; hpMax: number; ki: number; kiMax: number;           // số nguyên
  exp: string; expToNext: string; level: number;
  power: string; potential: string; gold: string;                  // BigInt dạng chuỗi
}
// { "hp": 200, "hpMax": 200, "ki": 200, "kiMax": 200, "exp": "0", "expToNext": "100", "level": 1,
//   "power": "0", "potential": "0", "gold": "0" }
```

### 5.14 `chat:message` và `system:notice` (S→C)

- `chat:message` kênh `map`: mỗi tin hợp lệ, gửi cả instance; `from` luôn có. Socket chỉ nhận chat bản đồ của một khu khi entity đã kích hoạt trong khu đó (vào room lúc `map:ready` hoặc lúc server tự kích hoạt); từ `map:enter` tới lúc kích hoạt (qua cổng, hồi sinh, nối lại) không nhận chat của khu cũ lẫn khu mới và không được gửi bù ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-302). Kênh `system`: mỗi `system:notice` kiểu `maintenance` (thông báo bảo trì đang hiệu lực ở lần kích hoạt đầu của kết nối `resumed: false`; báo tắt server) được gửi kèm ngay sau đó một `chat:message { channel: 'system', text, ts }` cùng nội dung tới đúng những socket nhận thông báo, để người lỡ toast vẫn đọc được; không có `from`; kiểu `info`, `warning`, `event` không được chép (A-294). `ts` = epoch ms server lúc phát. Client hiển thị dạng text thuần (React node `{text}`, Phaser `Text` không parse HTML/BBCode), khung `chat-log` giữ tối đa 100 dòng ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-93).
- `system:notice`: (1) portal không vào được (`warning`, tối đa 1 lần mỗi `PORTAL_COOLDOWN_MS`, D-38): chưa đạt cấp → "Cần đạt cấp {minLevel} để vào {tên bản đồ}" (GĐ1 hai portal thật đều có `minLevel` = 1 nên nhánh này được kiểm bằng map fixture có `minLevel` > 1 trong test integration `portal`), map đích đã đủ `MAX_INSTANCES_PER_MAP` khu đầy → "{tên bản đồ} đang đầy, hãy thử lại sau"; trong `PORTAL_COOLDOWN_MS` sau mỗi `map:enter`, chạm portal không làm gì và không có thông báo (§8.2); (2) thông báo `announcements` đang hiệu lực khi vào game lần đầu (`MAINTENANCE` → `maintenance`, `EVENT` → `event`, D-14); (3) báo trước khi tắt server (`maintenance`). `text` do server soạn sẵn bằng tiếng Việt (tên bản đồ lấy theo tên hiển thị của map), client hiển thị nguyên văn; đây là ngoại lệ có chủ đích của [ASSUMPTIONS.md](ASSUMPTIONS.md) A-15. Hiển thị toast `system-notice`, mặc định 5000 ms nếu không có `ttlMs`, tính từ lúc toast thực sự hiện (màn thấp hiện lần lượt từng toast, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-351).

```ts
export interface ChatMessagePayload { channel: 'map' | 'system'; from?: { eid: number; name: string }; text: string; ts: number }
export interface SystemNoticePayload { kind: 'info' | 'warning' | 'maintenance' | 'event'; text: string; ttlMs?: number }
// { "channel": "map", "from": { "eid": 7, "name": "Mây_Bạc" }, "text": "Chào cả làng!", "ts": 1795770001250 }
// { "kind": "warning", "text": "Cần đạt cấp 10 để vào Đồi Thử Nghiệm", "ttlMs": 4000 }   (map fixture của test)
```

### 5.15 `kicked` (S→C)

Server gửi `kicked` rồi gọi `socket.disconnect(true)` (engine.io xả bộ đệm ghi trước khi đóng). Client nhận lý do ngắt `io server disconnect` nên **không** tự kết nối lại, trừ `SERVER_SHUTDOWN`. Event đổi tên từ `session:kicked` thành `kicked` cho mọi lý do (D-10).

```ts
export type KickReason = 'LOGGED_IN_ELSEWHERE' | 'MAINTENANCE' | 'ACCOUNT_BANNED' | 'PROTOCOL_VIOLATION'
  | 'SERVER_SHUTDOWN' | 'IDLE_TIMEOUT' | 'SESSION_REVOKED' | 'CHARACTER_DELETED';
export interface KickedPayload { reason: KickReason; message: string }
// { "reason": "LOGGED_IN_ELSEWHERE", "message": "Tài khoản vừa đăng nhập ở nơi khác." }
```

| `reason` | Khi nào | Entity | Client |
|---|---|---|---|
| `LOGGED_IN_ELSEWHERE` | kết nối mới cùng tài khoản (D-10) | cùng nhân vật: chuyển sang socket mới, không despawn; khác: lưu + gỡ | `kicked-dialog` trong màn Game, nút "Về chọn nhân vật" ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-312) |
| `MAINTENANCE` | bật bảo trì lúc đang chạy (GĐ8; GĐ1 bảo trì cần restart, D-31) | lưu + gỡ | màn bảo trì |
| `ACCOUNT_BANNED` | khoá tài khoản lúc đang chơi (GĐ8) | lưu + gỡ | đăng xuất cục bộ, màn Login |
| `PROTOCOL_VIOLATION` | 10 vi phạm / 10 s (D-08) | lưu + gỡ ngay | `kicked-dialog`, nút "Về chọn nhân vật" (lý do lạ cũng vậy) |
| `SERVER_SHUTDOWN` | SIGINT, SIGTERM, SIGHUP, SIGBREAK; gửi sau khi flush xong (A-297) | đã flush lưu (D-02) | `reconnect-overlay` "Máy chủ đang khởi động lại" (A-311), tự `socket.connect()` theo lịch nối lại §1.4 (D-55) |
| `IDLE_TIMEOUT` | 30 phút (`IDLE_TIMEOUT_MS`) không có `move:input` nào với `buttons ≠ 0` và không chat | lưu + gỡ | `kicked-dialog` với nút "Vào lại" (dựng lại màn Game, cùng nhân vật) và "Về chọn nhân vật" |
| `SESSION_REVOKED` | đăng xuất / đặt lại mật khẩu / phát hiện dùng lại refresh token (`TOKEN_REUSE`, D-43) thu hồi phiên (D-30) | lưu + gỡ | xoá token RAM, màn Login |
| `CHARACTER_DELETED` | nhân vật đang online bị xoá ở tab khác | xoá mềm trước, rồi kick + gỡ (lần lưu cuối trả `'gone'`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-152) | về CharacterSelect kèm `char-select-notice` |

### 5.16 `error` và `time:pong` (S→C)

- `error` (D-08): lỗi/vi phạm của event **không có ack** (`move:input`, `time:ping`, event lạ, hoặc request thiếu hàm ack); tối đa 1 lần mỗi mã mỗi giây. `error` không nằm trong danh sách tên dành riêng của `emit` ở Socket.IO 4.x (`connect`, `connect_error`, `disconnect`, `disconnecting`, `newListener`, `removeListener`); client lắng nghe bằng `socket.on('error', …)`, không nhầm với `connect_error` hay `socket.io.on('error')` của Manager. Test integration GĐ1 phải xác nhận event này tới được client.
- `time:pong`: trả lời `time:ping`; `tick` là số thực = tick đang chạy + tiến độ trong tick `(performance.now() − thời điểm bắt đầu tick theo performance.now()) / TICK_MS` (cùng đồng hồ đơn điệu với scheduler, [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.3), làm tròn 2 chữ số; `serverTime` vẫn là `Date.now()`.

```ts
export interface ErrorPayload { code: ErrorCode; message: string; event?: string }
export interface TimePongPayload { clientTime: number; serverTime: number; tick: number }
// { "code": "RATE_LIMITED", "message": "Gửi input quá nhanh", "event": "move:input" }
// { "clientTime": 183245.7, "serverTime": 1795770002004, "tick": 48250.37 }
```

---

## 6. Snapshot & delta

### 6.1 Bố cục tuple

| Vị trí | Trường | Kiểu | Đơn vị | Làm tròn |
|---|---|---|---|---|
| `[0]` | `tick` | uint32 | tick server mà trạng thái thuộc về (sau khi mô phỏng xong tick đó) | — |
| `[1]` | `ackSeq` | uint32 | `lastProcessedSeq` của người nhận (0 nếu chưa xử lý input nào trong kết nối này) | — |
| `[2][0]` | `self.x` | number | px | 2 chữ số thập phân |
| `[2][1]` | `self.y` | number | px | 2 chữ số thập phân |
| `[2][2]` | `self.vx` | number | px/s | 2 chữ số thập phân |
| `[2][3]` | `self.vy` | number | px/s | 2 chữ số thập phân |
| `[2][4]` | `self.flags` | bitmask | `FACING_LEFT`, `GROUNDED` | — |
| `[3][i][0]` | `eid` | uint32 | — | — |
| `[3][i][1]` | `x` | int | px | `Math.round` |
| `[3][i][2]` | `y` | int | px | `Math.round` |
| `[3][i][3]` | `anim` | `AnimId` | — | — |
| `[3][i][4]` | `flags` | bitmask | `FACING_LEFT`, `GROUNDED`, `LINKDEAD` | — |

`self` không có `anim`: client tự suy ra bằng `deriveAnim` từ trạng thái dự đoán. `anim` của entity khác do server suy ra bằng `deriveAnim(state)` dùng chung; client không bao giờ gửi anim.

### 6.2 Làm tròn

- `round2(v) = Math.round(v * 100) / 100` cho `self`; entity khác `Math.round(v)` (sai số hiển thị ≤ 0.5 px).
- `stepPlayer` kết thúc bằng `quantizeState` (làm tròn `x`, `y`, `vx`, `vy` về 0.01) ở **cả client và server**, nên `self` trong snapshot trùng khít trạng thái nội bộ của server và việc replay ở client cho kết quả y hệt (sai số reconciliation bằng 0 khi không mất gói, không jitter).

### 6.3 Bộ nhớ "đã gửi" theo từng client

```ts
// apps/server/src/modules/world/client-view.ts
interface LastSent { x: number; y: number; anim: number; flags: number; tick: number }
interface ClientView {
  aoi: Set<number>;                 // eid đang trong tầm nhìn (đã gửi entity:spawn)
  lastSent: Map<number, LastSent>;  // tạo khi gửi entity:spawn, xoá khi gửi entity:despawn
}
```

### 6.4 Phát hiện thay đổi và keyframe

```ts
// apps/server/src/modules/world/snapshot-builder.ts (giả mã)
function buildSnapshot(view: ClientView, me: PlayerEntity, inst: MapInstance, tick: number): WorldSnapshot {
  const entities: EntityTuple[] = [];
  for (const eid of view.aoi) {
    const e = inst.get(eid);
    const last = view.lastSent.get(eid);
    if (!e || !last) continue;
    const x = Math.round(e.phys.x), y = Math.round(e.phys.y);
    const changed = x !== last.x || y !== last.y || e.anim !== last.anim || e.flags !== last.flags;
    if (changed || tick - last.tick >= SNAPSHOT_KEYFRAME_TICKS) {       // keyframe ≥ 1 lần/giây/entity
      entities.push([eid, x, y, e.anim, e.flags]);
      last.x = x; last.y = y; last.anim = e.anim; last.flags = e.flags; last.tick = tick;
    }
  }
  const p = me.phys;
  return [tick, me.input.lastProcessedSeq, [round2(p.x), round2(p.y), round2(p.vx), round2(p.vy), physicsFlags(p)], entities]; // self flags: chỉ FACING_LEFT, GROUNDED (§6.1)
}
```

- So sánh với **giá trị đã lượng tử hoá đã gửi cho chính client này**, không so với tick trước → trạng thái dừng cuối cùng luôn được gửi.
- Keyframe: entity không đổi vẫn được gửi lại sau `SNAPSHOT_KEYFRAME_TICKS` = 20 tick kể từ lần gửi gần nhất (≥ 1 lần/s, D-09). Vì `lastSent.tick` khởi tạo lúc spawn, keyframe các entity tự rải đều qua các tick.
- Quy ước client: entity **có trong AOI mà vắng mặt** trong một snapshot = không đổi so với mẫu gần nhất.

### 6.5 Bảo đảm trạng thái dừng cuối cùng luôn tới client

1. Socket.IO trên WebSocket/polling là kênh tin cậy, có thứ tự: snapshot đã emit thì tới nơi hoặc kết nối đứt (khi đó resume gửi lại toàn bộ AOI qua `entity:spawn`).
2. Snapshot **không** dùng `volatile.emit` (volatile có thể bỏ gói, làm `lastSent` sai lệch).
3. Áp lực ngược: nếu bộ đệm ghi engine.io của client có > 20 packet (`socket.conn.writeBuffer.length`), server **bỏ qua việc dựng** snapshot cho client đó ở tick này (không cập nhật `lastSent`) → snapshot kế tiếp tự mang mọi thay đổi tích luỹ.
4. Khi entity dừng, tick dừng làm `x`/`anim` khác lần gửi cuối → được gửi; từ đó không đổi → không gửi, client giữ nguyên.

### 6.6 Ngữ nghĩa tick và ack

- `tick` tăng 1 mỗi 50 ms ở `GameLoopService`; snapshot tick N chứa trạng thái **sau** bước mô phỏng của tick N. Với `SNAPSHOT_EVERY_N_TICKS = k`, chỉ tick chia hết cho k mới có snapshot.
- `ackSeq` = seq lớn nhất đã được server tiêu thụ (đã step, hoặc bị bỏ vì vượt ngân sách hay tràn hàng đợi mà vẫn được ack, D-35, §7.2) tính tới cuối tick N. Client bỏ mọi input có `seq ≤ ackSeq` khỏi buffer pending rồi replay phần còn lại.
- Snapshot có `tick` ≤ tick đã nhận trước đó bị client bỏ qua.

### 6.7 Ước lượng byte và băng thông (D-05)

Kích thước một snapshot (KB = 1024 byte):

| Thành phần | Byte |
|---|---|
| Khung Socket.IO `42/game,["world:snapshot",` … `]` | 27 |
| Header WebSocket server → client (payload 126–65535 B) | 2–4 |
| `[tick,ackSeq,` (tick ≤ 7 chữ số, seq ≤ 7 chữ số) | 17 |
| `self` ví dụ `[1234.56,567.89,-220,-123.45,3]` | ≤ 31 |
| Ngoặc mảng `entities` + đóng | 4 |
| **Cố định mỗi snapshot** | **≈ 83** |
| Mỗi entity `[1234,4480,768,2,3]` + dấu phẩy | **≈ 20** |

| Kịch bản (20 snapshot/s) | Entity mỗi snapshot | Byte/snapshot | Băng thông xuống |
|---|---|---|---|
| Đứng một mình | 0 | 83 | 1 660 B/s ≈ 1.6 KB/s |
| 20 người trong AOI, 30% di chuyển | 6 + 0.7 keyframe | ≈ 217 | ≈ 4.2 KB/s |
| 20 người trong AOI, tất cả di chuyển (tiêu chí D-05 ≤ 20 KB/s) | 20 | ≈ 483 | ≈ 9.4 KB/s |
| 50 người (đầy instance), 30% di chuyển | 15 + 1.75 keyframe | ≈ 418 | ≈ 8.2 KB/s |
| 50 người, tất cả di chuyển liên tục (xấu nhất) | 50 | ≈ 1 083 | ≈ 21.2 KB/s |

Phép tính 50 entity xấu nhất: `(83 + 50 × 20) × 20 = 21 660 B/s ≈ 21.2 KB/s`. Cộng thêm: `entity:spawn` khi vào map ≈ 190 B/entity (gồm `appearance.gender`, D-40; 50 entity ≈ 9.3 KB, một lần), `time:pong` ≈ 95 B mỗi 2 s, chat xấu nhất 50 người × 5 tin/10 s × ≈ 600 B ≈ 14.6 KB/s (thực tế thấp hơn nhiều). Chiều lên: `move:input` 33 B + 6 B header WebSocket có mask = 39 B × 20 = 780 B/s, `time:ping` ≈ 26 B/s → ≈ 0.8 KB/s, dưới ngân sách 3 KB/s lên do đội dev đặt ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-34). Nếu đo thực tế ở GĐ9 vượt ngân sách: gửi bitmask trường thay đổi thay vì cả tuple, hoặc tăng `SNAPSHOT_EVERY_N_TICKS` kèm tăng độ trễ nội suy (phải duyệt lại D-01). Định nghĩa byte dùng chung cho metrics dev, `tools/load-bot` và test (P1-35, `engineFrameBytes` trong `packages/shared/src/protocol/wire-bytes.ts`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-357): mỗi packet engine.io = payload khung WebSocket (1 ký tự loại packet engine.io + chuỗi UTF-8; packet không có data như ping/pong = 1 byte; nhị phân = `byteLength`) + header khung WebSocket (2 byte khi payload ≤ 125, 4 byte khi ≤ 65 535, còn lại 10 byte; chiều client → server cộng 4 byte mask). Không tính TCP/IP, TLS và bắt tay HTTP upgrade. Server đếm qua `socket.conn.on('packetCreate')` (S→C) và `socket.conn.on('packet')` (C→S) từ sự kiện `connection` của namespace `/game` (D-19); test integration `dev-metrics` đối chiếu công thức với byte TCP thật qua proxy đếm (khớp trong một khung heartbeat).

---

## 7. Tick, sequence & đồng bộ thời gian

### 7.1 Ngữ nghĩa `seq`

- `seq` là **uint32 bắt đầu từ 1 cho mỗi kết nối socket**, tăng đúng 1 mỗi bước mô phỏng của client.
- Mỗi lần gắn socket vào entity (kết nối mới, resume trong grace, đăng nhập đè cùng nhân vật), server đặt `queue = []`, `lastAcceptedSeq = lastProcessedSeq = 0`, `tokens = INPUT_BUCKET_CAPACITY`, `budget = INPUT_BUDGET_START`, `stallTicks = 0`, `overBudgetSince = null` (§7.2), `readyReceived = false`, `mapEnterSentAt = now`; với resume và đăng nhập đè cùng nhân vật, entity chuyển `LINKDEAD` (vẫn trong khu và trong AOI của người khác, bật cờ `LINKDEAD`, `linkdeadUntil = null`, chạy input trung tính, không tính ngân sách, D-35) cho tới khi được kích hoạt lại theo §5.4; handler `move:input`/`chat:send` bỏ qua packet nếu `p.socket !== socket` (socket đã `superseded`, §8.5). Client xoá buffer pending và bắt đầu lại từ 1 khi nhận `session:welcome` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-42).
- Hợp lệ khi `seq > lastAcceptedSeq` (tăng ngặt, không giới hạn bước nhảy: nhảy xa chỉ làm chính người gửi tự khoá các seq nhỏ hơn, zod đã chặn ngoài uint32). Seq cũ/trùng (replay, TC-P1-AC-07/08) → bỏ, `SEQ_INVALID`, **không** cập nhật `lastAcceptedSeq`, nên input hợp lệ tiếp theo vẫn được xử lý. Seq âm, số thực, chuỗi, > 2^32 − 1 bị zod chặn (`INVALID_PAYLOAD`).
- Client chạy 20 bước/s nên uint32 đủ cho hơn 6 năm trong một kết nối; không cần quay vòng.

### 7.2 Xử lý input phía server (D-35)

D-35 thay phần đếm input của D-08 bằng hai lớp tách biệt: **lớp 1** chống spam bằng token bucket; **lớp 2** chống speedhack bằng hàng đợi, giới hạn số input mỗi tick và ngân sách thời gian di chuyển, không dựa vào rate limit. Không còn cửa sổ trượt 30 input/1 s.

```ts
// apps/server/src/modules/movement/input-processor.ts (giả mã)
interface InputState {
  bucket: TokenBucketState;                      // lớp 1: { tokens, updatedAt } (ms đơn điệu) — movement/token-bucket.ts, dùng chung với map:ready, time:ping
  queue: Array<[seq: number, buttons: number]>;  // ≤ INPUT_QUEUE_MAX = 20 (1 s)
  lastAcceptedSeq: number; lastProcessedSeq: number;
  budget: number;                                // ngân sách thời gian: 0..INPUT_BUDGET_MAX, vào map bắt đầu INPUT_BUDGET_START
  stallTicks: number;                            // số tick liên tiếp không có input
  overBudgetSince: number | null;                // đầu chuỗi bỏ input vì vượt ngân sách (ms)
  lastOverBudgetAt: number; lastBudgetViolationAt: number;
}

// Lớp 1 — middleware rate limit (§3.4 bước 3), chỉ cho move:input
function takeInputToken(s: InputState, now: number): boolean {
  const b = s.bucket;
  b.tokens = Math.min(INPUT_BUCKET_CAPACITY, b.tokens + ((now - b.updatedAt) * INPUT_MAX_PER_SEC) / 1000);
  b.updatedAt = now;
  if (b.tokens < 1) return false;   // → bỏ, error RATE_LIMITED, tính vi phạm (D-08; ≤ 1 vi phạm/1000 ms, §3.5)
  b.tokens -= 1;
  return true;
}

// Luật nghiệp vụ (§3.4 bước 5), sau cổng D-29, bucket và zod
function onMoveInput(p: PlayerEntity, [seq, rawButtons]: MoveInput): ViolationCode | null {
  const s = p.input;
  if (!p.readyReceived || p.lifecycle !== 'ACTIVE') return null; // D-29/D-36: phòng thủ thêm (cổng §3.4 đã bỏ): lặng lẽ, không vi phạm
  if (seq <= s.lastAcceptedSeq) return 'SEQ_INVALID';            // §7.1: tăng ngặt, chống replay
  s.lastAcceptedSeq = seq;
  if (s.queue.length >= INPUT_QUEUE_MAX) {                       // tràn: bỏ input cũ nhất, KHÔNG error, KHÔNG vi phạm
    const [old] = s.queue.shift()!;
    s.lastProcessedSeq = Math.max(s.lastProcessedSeq, old);      // ack luôn input bị bỏ (client tự sửa)
    metrics.inputQueueDropped++;
  }
  s.queue.push([seq, rawButtons & BUTTONS_PHASE1_MASK]);
  if (rawButtons & BUTTONS_PHASE1_MASK) p.lastActiveAt = Date.now(); // cho IDLE_TIMEOUT
  return null;
}

// Lớp 2 — mỗi tick (ARCHITECTURE.md mục 8.2, bước 2a), cho entity ACTIVE có readyReceived = true
function processInputsForTick(p: PlayerEntity, grid: CollisionGrid, now: number): ViolationCode | null {
  const s = p.input;
  s.budget = Math.min(INPUT_BUDGET_MAX, s.budget + 1);          // +1 mỗi tick thực, trần 25
  let taken = 0, overBudget = false;
  if (s.queue.length === 0) {                                    // tick không có input
    s.stallTicks++;
    if (s.stallTicks > INPUT_STALL_MAX_TICKS) {                  // từ tick thứ 11: step trung tính, tốn 1 ngân sách
      p.phys = stepPlayer(p.phys, 0, grid, TICK_SEC);
      s.budget--;
    }                                                            // ≤ 10 tick: không step, đứng yên chờ input tới muộn
  } else {
    s.stallTicks = 0;
    while (s.queue.length > 0 && taken < MAX_INPUTS_PER_TICK) {  // tối đa 3 input/tick, kể cả input bị bỏ
      const [seq, buttons] = s.queue.shift()!;
      taken++; s.lastProcessedSeq = seq;                         // ack cả input bị bỏ vì vượt ngân sách
      if (s.budget < 1) { overBudget = true; continue; }         // vượt ngân sách: bỏ, không step
      p.phys = stepPlayer(p.phys, buttons, grid, TICK_SEC);      // mỗi input = đúng 1 tick mô phỏng
      s.budget--;
    }
  }
  return trackOverBudget(s, overBudget, now);
}

function trackOverBudget(s: InputState, overBudget: boolean, now: number): ViolationCode | null {
  if (s.overBudgetSince !== null && now - s.lastOverBudgetAt > INPUT_OVER_BUDGET_GAP_MS) s.overBudgetSince = null; // chuỗi đứt
  if (!overBudget) return null;
  if (s.overBudgetSince === null) s.overBudgetSince = now;
  s.lastOverBudgetAt = now;
  if (now - s.overBudgetSince > INPUT_OVER_BUDGET_GRACE_MS && now - s.lastBudgetViolationAt >= 1000) {
    s.lastBudgetViolationAt = now;
    return 'INPUT_OVER_BUDGET';                                  // error + vi phạm (D-08), tối đa 1 lần/1000 ms
  }
  return null;
}

function stepUnbudgeted(p: PlayerEntity, grid: CollisionGrid): void { // LINKDEAD hoặc readyReceived = false (D-35 ngoại lệ, D-36)
  p.phys = stepPlayer(p.phys, 0, grid, TICK_SEC);                // input trung tính mỗi tick, không tính ngân sách
}

function onSkip(p: PlayerEntity, skippedTicks: number): void {   // scheduler bỏ tick (ARCHITECTURE.md mục 8.3), chỉ cho entity ACTIVE có readyReceived
  p.input.budget = Math.min(INPUT_BUDGET_MAX, p.input.budget + skippedTicks);
}
```

- **Lớp 1 (chống spam):** mỗi socket có bucket sức chứa `INPUT_BUCKET_CAPACITY` = 60, nạp `INPUT_MAX_PER_SEC` = 30 token/giây, đầy khi gắn socket. Mỗi `move:input` qua cổng D-29 lấy 1 token; bucket rỗng thì input bị bỏ, `error RATE_LIMITED` và tính vi phạm (tối đa 1 vi phạm mỗi 1000 ms, §3.5). Flood kéo dài bị chặn ở mức trung bình 30 input/giây; một đợt gói dồn tới 60 input sau 1–2 giây nghẽn vẫn lọt qua.
- **Lớp 2 (chống speedhack):** mỗi input là đúng 1 tick mô phỏng; mỗi tick xử lý tối đa `MAX_INPUTS_PER_TICK` = 3 input (kể cả input bị bỏ vì vượt ngân sách); hàng đợi tối đa `INPUT_QUEUE_MAX` = 20 (1 giây), tràn thì bỏ input cũ nhất (không `error`, không vi phạm, chỉ tăng metric `inputQueueDropped`).
- **Ngân sách thời gian:** mỗi tick `budget = min(budget + 1, INPUT_BUDGET_MAX)` (25); mỗi bước mô phỏng (input thật hoặc bước trung tính khi đứng chờ quá lâu) trừ 1; vào map bắt đầu `INPUT_BUDGET_START` = 5. Vì vậy **tổng số bước ≤ số tick thực đã trôi + 5**, và phần để dành tối đa 20 tick (bằng `INPUT_QUEUE_MAX`): đứng yên ngừng gửi input không tích được thời gian để chạy nhanh về sau. Gửi 3 input/tick không làm nhân vật nhanh hơn (TC-P1-AC-06); nhảy trên không vẫn do `stepPlayer` quyết định (TC-P1-AC-10).
- **Vượt ngân sách:** input bị bỏ nhưng vẫn được ack (`lastProcessedSeq`), client đối chiếu và tự sửa (§7.6). Một chuỗi vượt ngân sách bắt đầu ở lần bỏ đầu tiên và đứt khi quá `INPUT_OVER_BUDGET_GAP_MS` = 1000 ms không có lần bỏ nào. Chuỗi kéo dài quá `INPUT_OVER_BUDGET_GRACE_MS` = 2000 ms thì tính vi phạm `INPUT_OVER_BUDGET` (kèm `error`), sau đó tối đa 1 vi phạm mỗi 1000 ms nếu chuỗi còn tiếp diễn. Ví dụ client chạy nhanh 1,5 lần (30 input/giây, vẫn dưới bucket): dùng hết 5 tick để dành, sau đó mỗi tick chỉ 1 bước được chạy, phần thừa bị bỏ, tốc độ không đổi; vi phạm đầu tiên khoảng giây thứ 2,5, đủ 10 vi phạm trong 10 giây (D-08) ở khoảng giây thứ 11–12 thì bị `kicked PROTOCOL_VIOLATION`.
- **Tick không có input:** server không step nhân vật tối đa `INPUT_STALL_MAX_TICKS` = 10 tick liên tiếp (500 ms); nhân vật đứng yên tại chỗ, kể cả đang trên không. Input tới muộn sau đó được step bù tối đa 3 input/tick, nên server tới đúng vị trí client đã dự đoán và không ai bị kéo lùi. Từ tick thứ 11 vẫn chưa có input mà socket còn sống, server step bằng input trung tính (`buttons = 0`: trọng lực tác dụng, chuyển động ngang dừng theo vật lý), mỗi bước tốn 1 ngân sách như input thường.
- **Ví dụ nghẽn mạng:**
  - Lệch nhịp timer (input tới sát ranh giới tick): có tick 0 input rồi tick sau 2 input; người khác thấy bước 0 rồi 2 (mỗi bước ≈ 11 px ở tốc độ chạy, trong giới hạn D-01).
  - TCP nghẽn 400 ms: 8 tick đứng yên, ngân sách lên tối đa 13; 8 gói tới cùng lúc (bucket còn đủ token) được step bù trong khoảng 4 tick; vị trí server khớp dự đoán của client.
  - TCP nghẽn 1 s: 10 tick đứng yên (ngân sách từ 5 lên 15) rồi 10 tick step trung tính (ngân sách giữ 15); khoảng 20 gói tới cùng lúc, hàng đợi giữ 20 gói mới nhất và xử lý 3 gói/tick; khi ngân sách cạn (khoảng tick thứ 8), phần vượt ngân sách bị bỏ (vẫn ack), sau đó mỗi tick chạy đúng 1 bước. 10 bước trung tính đã thay cho một phần input tới muộn nên vị trí server lệch dự đoán và client bị kéo lùi; đây là hành vi được chấp nhận khi nghẽn quá 500 ms (D-35).
  - Nghẽn lâu hơn 1 s: hàng đợi chỉ giữ 20 input mới nhất, phần cũ hơn bị bỏ khi tới (không vi phạm).
- **Tab ẩn:** client ngừng gửi input; sau 10 tick server chạy bước trung tính (nhân vật rơi xuống nếu đang trên không rồi đứng yên). Quay lại tab, client gửi đều 1 input/tick và mọi input được step bình thường.
- **Server bỏ tick** ([ARCHITECTURE.md](ARCHITECTURE.md) mục 8.3, AR-24): `tick` vẫn cộng k và `onSkip` cộng k ngân sách (trần 25) cho mọi entity `ACTIVE` có `readyReceived = true`, nên input dồn trong lúc server treo được step bù tối đa 3 bước/tick; tổng số bước vẫn ≤ số tick đồng hồ + 5.
- **Ngoại lệ (D-35, D-36):** entity `LINKDEAD` (mất socket trong grace D-10, hoặc vừa gắn socket mới khi resume/đăng nhập đè) và entity `ACTIVE` có `readyReceived = false` (server đã tự kích hoạt sau `MAP_READY_TIMEOUT_MS`) chạy `stepUnbudgeted` mỗi tick: input trung tính, không tính ngân sách, không đọc hàng đợi. Entity `LOADING` không được mô phỏng (vòng tick chỉ duyệt `ACTIVE`/`LINKDEAD`, [ARCHITECTURE.md](ARCHITECTURE.md) mục 8.2): đứng yên tại `spawn` đã gửi trong `map:enter`, `vx = vy = 0`, khớp §5.8; vì vậy vế "chưa nhận `map:ready`" của D-35 chỉ áp dụng cho entity đã `ACTIVE` do hết `MAP_READY_TIMEOUT_MS` (D-36). Theo D-39, entity `LINKDEAD` không xét portal; rơi khỏi đáy map thì được đặt lại ngay về spawn `default` của khu hiện tại (`vx = vy = 0`), vẫn `LINKDEAD`, không qua `LOADING`, không gửi `map:enter`; vị trí mới tới client qua `map:enter { reason: 'resume' }` khi nối lại hoặc `world:snapshot` đầu tiên sau khi kích hoạt ([ARCHITECTURE.md](ARCHITECTURE.md) mục 8.2).
- **Đồng hồ client chạy nhanh hơn server vài phần triệu:** thỉnh thoảng một input vượt ngân sách bị bỏ (client sửa 1 bước, ≈ 11 px); khoảng cách giữa hai lần bỏ lớn hơn 1000 ms nên không thành chuỗi và không tính vi phạm. Metric `inputQueueDepthP95` > 1 trên localhost với mạng ổn định là lỗi.
- **Đặt lại trạng thái:** mỗi lần gắn socket (§7.1): `bucket.tokens = INPUT_BUCKET_CAPACITY`, `bucket.updatedAt = now`, `queue = []`, `lastAcceptedSeq = lastProcessedSeq = 0`, `budget = INPUT_BUDGET_START`, `stallTicks = 0`, `overBudgetSince = null`, `lastOverBudgetAt = lastBudgetViolationAt = 0`. Khi entity vào `LOADING` (portal, respawn): `queue = []`, `budget = INPUT_BUDGET_START`, `stallTicks = 0`, `overBudgetSince = null`, `readyReceived = false`, `mapEnterSentAt = now`; bucket giữ nguyên (thuộc socket, không thuộc map). Ngân sách chỉ bắt đầu cộng từ tick sau `map:ready`. Input đang bay lúc `LOADING` bị cổng §3.4 bỏ lặng lẽ (D-29) và không cập nhật `lastAcceptedSeq`. Client đã xoá buffer pending khi nhận `map:enter` và vẫn tăng `nextSeq` tiếp (không đặt lại), nên input đầu tiên sau ack `map:ready` luôn có seq > `lastAcceptedSeq`.

### 7.3 Đồng bộ đồng hồ

Client dùng đồng hồ đơn điệu `performance.now()` (không bị nhảy khi người dùng chỉnh giờ hệ thống):

```
t0  = performance.now() khi gửi time:ping        (clientTime = t0)
t1  = performance.now() khi nhận time:pong
rtt = t1 − t0
offset = serverTime − (t0 + rtt / 2)             → serverNow(t) ≈ t + offset
Giữ CLOCK_SYNC_SAMPLES = 10 mẫu gần nhất; dùng mẫu có rtt NHỎ NHẤT (ít bị xếp hàng nhất) cho offset và mốc tick.
pingMs (HUD hud-ping, __DW_DEBUG__.pingMs) = trung vị rtt của PING_MEDIAN_SAMPLES = 5 mẫu thật gần nhất; null trước pong đầu tiên (A-229).
```

```ts
// apps/client/src/net/clock-sync.ts
interface ClockSample { rtt: number; offset: number; serverTime: number; tick: number }
export class ClockSync {
  private samples: ClockSample[] = [];
  private readonly render = new RenderClock();                             // đồng hồ vẽ, net/render-clock.ts (§7.4)
  onPong(p: TimePongPayload, now = performance.now()): void {
    const rtt = now - p.clientTime;
    if (rtt < 0 || rtt > CLOCK_SAMPLE_MAX_RTT_MS) return;                  // mẫu hỏng (10 000 ms)
    this.render.commit(now, this.targetTick(now));                         // D-54: chốt đồng hồ vẽ theo đích cũ (§7.4)
    this.samples.push({ rtt, offset: p.serverTime - (p.clientTime + rtt / 2), serverTime: p.serverTime, tick: p.tick });
    if (this.samples.length > CLOCK_SYNC_SAMPLES) this.samples.shift();
    this.select(now, this.render.notedTick);                               // chọn lại mẫu của đích (§7.4)
  }
  best(): ClockSample | undefined {
    return this.samples.reduce<ClockSample | undefined>((b, s) => (b === undefined || s.rtt < b.rtt ? s : b), undefined);
  }
  serverNow(now = performance.now()): number { const b = this.best(); return b ? now + b.offset : NaN; }
  serverTickNow(now = performance.now()): number {
    const b = this.best();
    return b ? b.tick + (now + b.offset - b.serverTime) / TICK_MS : NaN;  // tick server đang chạy (số thực)
  }
}
```

Trước pong đầu tiên, client dùng `session:welcome` làm mẫu tạm (`rtt` coi như 0); khi nhận `time:pong` đầu tiên, client xoá mẫu tạm (`samples = []`) rồi mới thêm mẫu pong, để mẫu tạm không thắng mọi mẫu thật trong `best()`. `session:welcome` luôn khởi tạo lại `ClockSync` vì server có thể vừa khởi động lại (kể cả bỏ neo đồng hồ vẽ, §7.4).

Mẫu pong hợp lệ đổi đích của đồng hồ vẽ, nên `onPong` làm đúng thứ tự: kiểm mẫu (rtt âm, > 10 s hoặc dữ liệu không hữu hạn thì bỏ, không chạm đồng hồ vẽ) → **chốt** đồng hồ vẽ tới `now` theo đích cũ (`RenderClock.commit`) → thêm mẫu, bỏ mẫu tạm → chọn lại mẫu của đích (`sel`, §7.4). Nhờ vậy tick vẽ tại lúc pong bằng đúng giá trị đọc ngay trước pong; đích mới chỉ có tác dụng từ `now` trở đi (D-54, unit `net/clock-sync.spec.ts`).

### 7.4 Ước lượng tick server và đồng hồ vẽ (D-54)

Từ D-54, tick nội suy entity khác (`renderTick`) không còn gắn cứng `arrivalTick − 2`: công thức cũ trở thành **đích** của một đồng hồ vẽ chạy liên tục (`RenderClock`, `apps/client/src/net/render-clock.ts`) do `ClockSync` duy nhất của phiên giữ ([ARCHITECTURE.md](ARCHITECTURE.md) mục 9.3–9.5, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-385). Mục này có sáu phần: đích, đồng hồ vẽ, bất biến, cách đo, giới hạn, hợp đồng gọi.

**1. Đích** (công thức cũ, đổi tên thành `targetTick`):

```
serverTickNow(t) = tick_b + (t + offset_b − serverTime_b) / TICK_MS         (b = mẫu rtt nhỏ nhất)
arrivalTick(t)   = serverTickNow(t) − (rtt_b / 2) / TICK_MS                  ≈ tick của snapshot vừa tới lúc t
targetTick(t)    = arrivalAt(sel, t) − INTERP_DELAY_MS / TICK_MS             = arrivalTick(t) − 2 khi sel = b; NaN trước welcome
```

- `sel` (mẫu pong định nghĩa đích) được giữ lại và **chỉ chọn lại lúc có sự kiện** (`time:pong` hợp lệ, ghi nhận snapshot, reset): `sel = best()`; nhưng nếu tick snapshot mới nhất đã ghi nhận L hữu hạn và đích theo `best()` lúc đó > L + `RENDER_TICK_MAX_AHEAD` (2) hoặc < L − `RENDER_TICK_MAX_BEHIND` (4) (sau khi mạng nghẽn hoặc server tụt nhịp) thì `sel = latest()` (mẫu pong mới nhất). Giữa hai sự kiện `targetTick` tuyến tính, tăng đúng 1 tick mỗi `TICK_MS`.
- `serverTickNow` và `arrivalTick` (dùng cho `__DW_DEBUG__.tick`, `interp.bufferMs`) vẫn tính theo `best()` ở mỗi lần đọc.

**2. Đồng hồ vẽ.** Trạng thái: đã neo hay chưa, tick vẽ R đã chốt tại mốc `at`, L = tick snapshot mới nhất đã ghi nhận. Với g = L − R (số tick dữ liệu còn trước tick vẽ) và λ = T − R (T = `targetTick`), R tăng theo tốc độ (tick vẽ / tick thật):

| Vùng theo g | Tốc độ |
|---|---|
| g ≤ `RENDER_CLOCK_FLOOR_TICKS` = 0,5 (sàn) | 0: đứng ở R = L − 0,5 chờ dữ liệu |
| 0,5 < g ≤ `RENDER_CLOCK_BRAKE_TICKS` = 0,7 (hãm) | min(tốc độ gốc, `RENDER_CLOCK_BRAKE_RATE` = 0,5) |
| g > 0,7 (tự do) | tốc độ gốc |

| λ | Tốc độ gốc |
|---|---|
| λ > 0 (R chậm hơn đích) | `RENDER_CLOCK_CATCHUP_RATE` = 1,5: trễ λ ms bù xong trong 2λ ms |
| λ < 0 (R nhanh hơn đích, ví dụ đích lùi lúc đổi mẫu pong) | `RENDER_CLOCK_SLOWDOWN_RATE` = 0,5 |
| λ = 0 | 1 |
| \|λ\| > `RENDER_CLOCK_TRUST_TICKS` = 4, hoặc đích không hữu hạn | 1: đích sai, bỏ qua; R chạy theo đồng hồ của client, vẫn trong dải sàn–trần |

- **Trần:** lúc ghi nhận snapshot `tick` mà tick − R > `RENDER_CLOCK_CEIL_TICKS` = 2,5 thì R nhảy tới tick − 2,5. Đây là cú nhảy duy nhất của đồng hồ vẽ: chỉ tiến, chỉ ở lúc ghi nhận snapshot, có đếm (`jumps`, `jumpMaxTicks`); nội suy làm mượt nó theo §7.5.
- **Neo:** snapshot đầu tiên sau khởi tạo hoặc reset đặt R = T kẹp vào [tick − (2,5 − `RENDER_CLOCK_ANCHOR_MARGIN_TICKS`), tick − (1 + 0,5)] = [tick − 2,4; tick − 1,5]; T không hữu hạn (chưa có welcome) thì R = tick − 2. Cận trên bảo đảm snapshot đầu tới muộn vẫn đo ≥ 75 ms.
- **Reset:** `session:welcome` (`resetWithWelcome`: bỏ mẫu cũ, L = NaN, bỏ neo) và `map:enter` (`resetRender`; `WorldFeed` gọi cả ở welcome, gọi lại vô hại). Chưa neo thì `renderTick(t)` = `targetTick(t)`.
- **Đọc thuần:** `renderTick(now)` (một tham số) tích phân từ (R, `at`) đã chốt tới `now` vào biến cục bộ, không đổi trạng thái; trạng thái chỉ đổi ở sự kiện (ghi nhận snapshot, pong, reset). Vì vậy nội suy, `SmoothnessMeter` và `DebugRecorder` đọc cùng `now` được cùng một giá trị, và kết quả không phụ thuộc số lần đọc. `now` sớm hơn lần chốt cuối thì trả R đã chốt (không lùi).
- **Tích phân chính xác từng đoạn tuyến tính** (không bước Euler): một đoạn dừng ở điểm sớm nhất trong các điểm λ về 0 (bám xong đích), g chạm 0,7 (vào vùng hãm), g chạm 0,5 (chạm sàn), `now`; ở biên gán thẳng R = L − 0,7 hoặc R = L − 0,5. Một lần đọc cần tối đa 4 đoạn (chặn an toàn 8; ngoại lệ ở giới hạn 8), không cấp phát.
- Bộ đếm chỉ để báo cáo, tăng đơn điệu suốt màn Game, không đặt lại khi neo lại: `jumps`, `jumpMaxTicks`, `holds` (số lần chạm sàn), `holdMs`, `brakeMs`, `anchors` (`ClockReadout.renderClockStats()`, `__DW_DEBUG__.interp.renderClock`, [ARCHITECTURE.md](ARCHITECTURE.md) mục 16.3).

**3. Bất biến** (unit `apps/client/src/net/render-clock.spec.ts`; ràng buộc giữa các hằng ở `packages/shared/src/constants/constants.spec.ts`):
- **I1.** Khi đã neo, 0,5 ≤ g ≤ 2,5 mọi lúc; ngay sau khi ghi nhận một snapshot, 1,5 ≤ g ≤ 2,5.
- **I2.** Mọi mẫu D-49 của snapshot áp dụng đúng thứ tự nằm trong [75, 125] ms **theo cấu trúc**. Vế (a) của NT1-23 (70–130 ms) vì thế được thoả bởi chính thiết kế của đồng hồ vẽ, không còn là một phép kiểm độc lập; vế (b), (c), (d) vẫn là các phép kiểm độc lập, và là nơi lộ ra cái giá của việc hấp thụ snapshot tới muộn.
- **I3.** Khi đã neo, R không bao giờ giảm; cú nhảy chỉ có ở trần, chỉ tiến, có đếm.
- **I4.** Mỗi frame R tiến ≤ 1,5 × Δt / 50 tick cộng các cú nhảy trần trong frame đó. Frame 16,7 ms: 5,5 px ở 220 px/s, 16,5 px ở 658 px/s (nhảy kèm chạy), 22,5 px ở 900 px/s.
- **I5.** Nếu mọi snapshot được áp dụng ≤ 15 ms sau hạn và đích chính xác thì R ≡ T, giống hệt hành vi trước D-54 (độ trễ đo = 100 ms − độ muộn, lệch (d) không đổi).

**4. Cách đo** (giữ nguyên ngưỡng D-01 và cách đo D-49): mẫu (a) = `(tick − renderTick(now)) × 50 ms`, đọc ngay sau `noteSnapshot(tick, now)` với cùng `now`, ở mỗi `world:snapshot` mới được áp dụng (không tính bản giữ lại trước khi dựng map), bỏ 2 s đầu sau `session:welcome`/`map:enter`; mọi mẫu phải trong 70–130 ms ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-303, [DECISIONS.md](DECISIONS.md) D-49). Chuỗi cùng công thức đọc mỗi frame (`interpDelayFrameMs`) nay nằm trong 25–125 ms (g ∈ [0,5; 2,5]) và vẫn chỉ để tham khảo. Chỉ để báo cáo, không phải cổng (D-56 (6)): `smoothness.extras.targetDelay { min, outside70_130 }` là cùng mẫu đó tính bằng `targetTick`, tức điều công thức cũ đã đo, để các lần snapshot tới muộn mà đồng hồ vẽ đã hấp thụ vẫn hiện trong báo cáo; cùng bộ đếm `interp.renderClock`.

**5. Giới hạn** (điều D-54 không bảo đảm được, A-385):
1. Đợt từ 4 snapshot dồn liền nhau trở lên (nghẽn khoảng ≥ 150 ms): (b) có thể trượt với entity đang trên không. Đợt từ 5 trở lên (khoảng ≥ 200 ms): (b) hoặc (d) trượt với người đang chạy. Đây là giới hạn hình học; (a) vẫn đạt.
2. (d) ngay sau một cặp hay một đợt dồn: g ở 2,4–2,5 trong khoảng 14 ms (khoảng một frame); nếu tick mới nhất mang 2 input thì lệch có thể tới 22 + 11 × 1,5 = 38,5 px. Ước lượng thô 2–3 % mỗi lần có cặp dồn, giả định khoảng 3 % tick mang 2 input; tỉ lệ này chưa đo.
3. Main thread của trang bị nghẽn vẫn làm trượt (b) và (c). Hãm chỉ giúp khi bộ đệm đã thấp lúc nghẽn bắt đầu; trong lúc bắt kịp, entity 658 px/s vượt 32 px từ frame khoảng 32 ms (48 ms ở tốc độ 1).
4. (c) FPS không đổi.
5. Lệch đồng hồ nằm trong ngưỡng tin 4 tick (mạng bất đối xứng thật; ở localhost lệch < 0,05 tick): chạy–dừng quanh 75 ms, hoặc nhảy trần ở mỗi snapshot (lệch −1,5 tick: mỗi snapshot nhảy 0,5 tick).
6. Điều kiện: `SNAPSHOT_EVERY_N_TICKS` = 1.
7. Cặp snapshot dồn sau quãng nghẽn s dài hơn khoảng 72 ms rồi một snapshot đúng hạn: trong cặp vẫn đo đúng 75 và 125 ms, không nhảy; nhưng ngay sau cặp R = L − 2,5 (R vừa đứng ở sàn của snapshot trước cặp) với λ = s/50 − 0,5 tick, snapshot kế tới sau Δ ms (Δ = 105 − s khi nó trễ 5 ms như thường lệ), R bắt kịp ở tốc độ 1,5 nhưng chưa tới (tick của snapshot đó) − 2,5 nên ở snapshot đó có một cú nhảy trần, chỉ tiến, có đếm, cỡ 1 − 0,03 × Δ tick khi Δ < 33,3 ms: s = 75 → 0,1 tick, tối đa khoảng 0,85 tick khi s gần 100 ms (cặp gần thành đợt 3). Người chạy 220 px/s: cú nhảy ≤ 9,4 px, vẽ thẳng; vật đi dọc nhanh (31 px/tick): bước của frame có cú nhảy tới khoảng (0,85 + 0,5) × 31 ≈ 42 px, vượt 30 px nên được làm mượt (§7.5), như đợt 3 snapshot. Unit RC3 (`render-clock.spec.ts`).
8. Tick từ 2^25 (server chạy liên tục khoảng 19,4 ngày): sai số làm tròn làm vòng tính đoạn dùng hết chặn an toàn, mất đoạn hãm trước khi đứng ở sàn, và các bộ đếm `holds`, `holdMs`, `brakeMs` đếm thiếu; sàn 0,5 tick vẫn giữ. Chưa sửa (A-385).

**6. Hợp đồng gọi:**
- `WorldFeed` (`apps/client/src/game/runtime/world-feed.ts`) là đường áp dụng snapshot **duy nhất**; nó nhận `clock: Pick<RenderClockInput, 'noteSnapshot' | 'resetRender'>` và `now` (`performance.now()`); `GameRuntime` nối như vậy ở cả production và dev.
- Mỗi snapshot áp dụng, kể cả bản giữ lại trước khi dựng map: lấy `t = now()` một lần rồi gọi đúng thứ tự `prediction.reconcile` → `remote.applySnapshot` → `clock.noteSnapshot(tick, t)` → `onSnapshotApplied(tick, buffered, t)` (SmoothnessMeter lấy mẫu D-49, bỏ bản giữ lại) → `transition.onSnapshot()`.
- `noteSnapshot(tick, now)`: đã neo mà tick ≤ L thì bỏ qua; chốt R tới `now` theo L và `sel` cũ; đặt L = tick rồi chọn lại `sel`; chưa neo thì neo, đã neo thì áp trần.
- `onPong` chốt trước khi đổi mẫu (§7.3). `WorldFeed.onWelcome` và `onMapEnter` gọi `clock.resetRender()`.
- Mọi người đọc gọi `ClockSync.renderTick(now)`: `InterpolationSystem` mỗi frame (kèm `renderJumps()` để biết có cú nhảy, §7.5), `SmoothnessMeter` ở mỗi snapshot áp dụng, `DebugRecorder` mỗi frame.
- Đường áp dụng snapshot mới nào quên `noteSnapshot` thì đồng hồ vẽ đứng ở sàn; thứ tự và cùng `now` được khoá bằng `world-feed.spec.ts` và `game-runtime.spec.ts`.

### 7.5 Dòng thời gian nội suy (entity khác)

```
tick server:     100      101      102      103      104   ← server đang mô phỏng 104
                  |--------|--------|--------|--------|
snapshot tới:          100      101      102      103       (trễ một chiều ≈ rtt/2)
lúc arrivalTick ≈ 103.4 → renderTick ≈ 101.4 → nội suy giữa mẫu 101 và 102, alpha = 0.4
                         (trạng thái ổn định: tick vẽ ≡ đích arrivalTick − 2, §7.4 I5)
```

- Tìm `s0.tick ≤ renderTick < s1.tick`; `alpha = (renderTick − s0.tick) / (s1.tick − s0.tick)`; `x = s0.x + (s1.x − s0.x) × alpha` (y tương tự); `anim`, `flags` lấy theo `s0`.
- Entity vắng trong snapshot đã nhận = giữ nguyên mẫu trước (không ngoại suy). Khi entity có lại trong snapshot sau một quãng vắng, client chèn một mẫu ngầm bằng mẫu cũ tại tick của snapshot liền trước rồi mới thêm mẫu mới, để chuyển động bắt đầu đúng tick ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-305).
- Chưa có snapshot cho `renderTick` (bộ đệm cạn) và entity có mặt trong snapshot mới nhất → ngoại suy tuyến tính theo vận tốc của 2 mẫu cuối (cách nhau ≤ 2 tick), tối đa 100 ms, sau đó đứng yên; entity đang đứng yên không bao giờ bị ngoại suy. Từ D-54 đây chỉ là lưới an toàn **trước khi đồng hồ vẽ neo**: khi đã neo, `renderTick` ≤ tick snapshot mới nhất − 0,5 (I1, §7.4) nên bộ đệm không cạn; thiếu dữ liệu thì đồng hồ vẽ đứng ở sàn chờ thay vì ngoại suy. Khi có dữ liệu lại sau ngoại suy, sai lệch 0,5–96 px được làm mượt bằng offset giảm tuyến tính trong `RECONCILE_SMOOTH_MS`; vị trí vẽ đổi > 96 px giữa 2 frame thì đặt thẳng (`snap`). Frame `snap` chỉ là gián đoạn (bỏ khỏi D-01 (b)) khi giữa hai frame vị trí vẽ đi qua hai mẫu server liên tiếp lệch > 96 px (tick vẽ của frame trước đã ra khỏi bộ đệm 20 mẫu thì điểm vẽ của frame trước thay cho các mẫu đã mất); `snap` do client (frame giật, đồng hồ nhảy) vẫn tính bước cho D-01 (b) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-304, A-305).
- Hai mẫu liên tiếp lệch > 96 px (3 tile, lớn hơn gấp đôi quãng rơi tối đa 45 px/tick) → không nội suy, đặt thẳng vị trí mới.
- Làm mượt cú nhảy của đồng hồ vẽ (D-54): `InterpolationSystem.update()` đọc `renderJumps()` một lần mỗi frame; số đó đổi so với frame trước nghĩa là đồng hồ vẽ vừa nhảy tới trần (§7.4). Sau nhánh `snap` (> 96 px) và nhánh thoát ngoại suy ở trên, nếu đồng hồ vừa nhảy và đích của entity đổi > `CLOCK_JUMP_SMOOTH_PX` = 30 px (`TILE_SIZE − 2`, hằng của client ở `apps/client/src/game/game-constants.ts`) giữa 2 frame thì hình giữ đúng chỗ vừa vẽ (offset = vị trí vẽ trước − đích mới, cùng cách của nhánh thoát ngoại suy) rồi trượt về đích trong `RECONCILE_SMOOTH_MS`. Frame đó không phải gián đoạn (`discontinuity` = false) nên bước vẫn tính cho D-01 (b). Đích đổi ≤ 30 px thì vẽ thẳng, nên với cú nhảy tới 2 tick người đang chạy vẫn giữ được (d); đích đổi > 96 px vẫn theo quy tắc `snap`.
- Giữ mẫu của 1 s gần nhất (20 tick) mỗi entity; đối tượng mẫu lấy từ pool để không tạo rác mỗi frame.

### 7.6 Prediction và reconciliation (nhân vật mình)

Vòng lặp cố định ở client:

```ts
// apps/client/src/game/systems/prediction-system.ts (giả mã)
accumulator += frameDeltaMs;
if (accumulator > CLIENT_MAX_STEPS_PER_FRAME * TICK_MS) accumulator = TICK_MS;   // tab vừa hiện lại: không gửi dồn
while (lifecycle === 'ACTIVE' && accumulator >= TICK_MS) {
  const buttons = inputSystem.sample();                 // 0 khi đang gõ chat
  const seq = nextSeq++;
  socket.emit('move:input', [seq, buttons]);
  prev = predicted;
  predicted = stepPlayer(predicted, buttons, grid, TICK_SEC);
  pending.push({ seq, buttons }); history.set(seq, predicted);
  accumulator -= TICK_MS;
}
renderPos = lerp(prev, predicted, accumulator / TICK_MS) + currentVisualOffset();  // render 60 fps
```

Khi nhận snapshot:

```ts
function reconcile([, ackSeq, [x, y, vx, vy, flags]]: WorldSnapshot): void {
  while (pending.length > 0 && pending[0]!.seq <= ackSeq) pending.shift();
  history.deleteBelow(ackSeq);
  const base = history.get(ackSeq) ?? initialPhysState();           // giữ bộ đếm nội bộ (coyote, jump buffer)
  let state: PhysState = { ...base, x, y, vx, vy,
    grounded: (flags & EntityFlags.GROUNDED) !== 0, facingLeft: (flags & EntityFlags.FACING_LEFT) !== 0 };
  for (const inp of pending) { state = stepPlayer(state, inp.buttons, grid, TICK_SEC); history.set(inp.seq, state); }
  const ex = predicted.x - state.x, ey = predicted.y - state.y;
  const err = Math.hypot(ex, ey);
  if (err < RECONCILE_IGNORE_PX) return;                            // < 0.5 px: giữ dự đoán
  debug.corrections++;                                              // __DW_DEBUG__.self.corrections (D-18)
  if (err < RECONCILE_SNAP_PX) {                                    // 0.5–64 px: làm mượt
    visualOffset = { x: currentVisualOffset().x + ex, y: currentVisualOffset().y + ey, start: performance.now() };
  } else {                                                          // ≥ 64 px: snap ngay
    visualOffset = { x: 0, y: 0, start: 0 };
  }
  prev = { ...prev, x: prev.x - ex, y: prev.y - ey };               // dịch cả mẫu trước để không giật 1 frame
  predicted = state;
}
// currentVisualOffset(): offset × max(0, 1 − (now − start) / RECONCILE_SMOOTH_MS) → về 0 tuyến tính trong 100 ms
```

`__DW_DEBUG__.self` (D-18) lấy trực tiếp từ đây: `predicted {x,y}`, `server {x,y}` (self của snapshot cuối), `ackSeq`, `pendingInputs = pending.length`, `corrections`. Ở trạng thái ổn định, vị trí hiển thị của người khác trễ ≈ 100 ms ≈ 22 px ở `RUN_SPEED`, trong ngưỡng 33 px của D-01. Ngưỡng 33 px của D-01 kiểm cho cả người khác (`entities[].x/y` so với `entities[].serverX/serverY`) và chính mình (`self.predicted` so với `self.server`), bằng các trường dev ở [ARCHITECTURE.md](ARCHITECTURE.md) mục 16.3.

---

## 8. Luồng

### 8.1 Vào game

```mermaid
sequenceDiagram
    autonumber
    actor U as Người chơi
    participant C as Client
    participant API as REST API
    participant GW as Game Gateway
    participant W as MapInstance
    participant R as Redis
    participant DB as PostgreSQL
    C->>API: GET /api/characters với Bearer
    API-->>C: 200 danh sách nhân vật
    U->>C: Chọn nhân vật, bấm Vào game
    C->>GW: CONNECT /game, auth do hàm sinh
    GW->>R: Rate limit, auth:revoked:sid, presence:acc
    GW->>DB: Đọc account và character
    GW->>W: Chọn instance chưa đầy, tạo PlayerEntity ở LOADING
    GW->>R: Ghi presence:acc, online:chars
    GW-->>C: session:welcome resumed=false
    GW-->>C: map:enter reason=login
    C->>C: Tải asset map, dựng scene
    C->>GW: map:ready mapId, instanceId kèm ack
    GW->>W: ACTIVE, join room map:dawn_village:1, tính AOI
    GW-->>C: ack ok=true
    W-->>C: entity:spawn toàn bộ AOI
    W-->>C: player:stats
    loop Mỗi tick 50 ms
        C->>GW: move:input seq, buttons
        W-->>C: world:snapshot tick, ackSeq, self, entities
    end
```

### 8.2 Chuyển map qua portal (D-09, D-38)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client A
    participant W1 as Instance dawn_village 1
    participant W2 as Instance windy_meadow 1
    participant O as Người chơi khác
    participant DB as PostgreSQL
    Note over W1: Tick N bước 2, hitbox A chồng portal to_windy_meadow
    alt Còn PORTAL_COOLDOWN_MS kể từ map:enter gần nhất
        W1->>W1: Bỏ qua portal, không đẩy lùi, không thông báo
    else Chưa đạt minLevel hoặc windy_meadow đã đủ MAX_INSTANCES_PER_MAP khu đầy
        W1->>W1: Đẩy A lùi ra ngoài vùng portal, vx = 0
        W1-->>C: system:notice kind=warning
    else Đủ điều kiện
        W1-->>O: entity:despawn gồm eid của A
        W1->>W1: Gỡ A khỏi instance, rời room map:dawn_village:1
        W1->>DB: Lưu vị trí bất đồng bộ, ngoài tick
        W1->>W2: Xếp A vào instance chưa đầy, spawn from_dawn_village, LOADING
        W2-->>C: map:enter reason=portal
        C->>C: Fade-out 300 ms, ngừng input, tải asset, dựng scene
        C->>W2: map:ready kèm ack
        W2->>W2: ACTIVE, join room map:windy_meadow:1
        W2-->>C: ack ok=true, entity:spawn AOI, player:stats
        W2-->>O: entity:spawn của A tới người có A trong AOI
        W2-->>C: world:snapshot
        C->>C: Fade-in
    end
    Note over W2: Quá MAP_READY_TIMEOUT_MS 15000 mà chưa ready thì server tự kích hoạt
```

### 8.3 Reconnect và resume trong grace 10 s (D-10)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant API as REST API
    participant GW as Game Gateway
    participant W as MapInstance
    participant O as Người chơi khác
    C--xGW: Mất mạng, transport close hoặc ping timeout
    GW->>W: Entity sang LINKDEAD, hẹn giờ RECONNECT_GRACE_MS 10000
    W-->>O: world:snapshot có cờ LINKDEAD, input trung tính, rơi xuống nếu đang trên không rồi đứng yên (D-35)
    C->>C: Hiện reconnect-overlay sau 1 s, GameSocket tự thử lại theo lịch D-55 mục 1.4, 4 mốc trong grace
    opt Access token còn dưới 30 s
        C->>API: POST /api/auth/refresh
        API-->>C: 200 accessToken mới
    end
    C->>GW: CONNECT /game, auth do hàm sinh với token mới
    alt Cùng tài khoản và nhân vật, entity còn trong RAM (A-287)
        GW->>W: Huỷ hẹn giờ, gắn socket mới vào entity cũ, đặt lại seq về 0
        GW-->>C: session:welcome resumed=true
        GW-->>C: map:enter reason=resume
        C->>GW: map:ready kèm ack
        GW->>W: Xoá cờ LINKDEAD, ACTIVE
        W-->>C: entity:spawn toàn bộ AOI, player:stats, world:snapshot
    else Entity đã bị gỡ (hết grace, không có handshake giữ khoá)
        W->>W: Lưu DB, gỡ entity, xoá presence
        W-->>O: entity:despawn
        GW-->>C: session:welcome resumed=false, entity mới nạp từ DB
    end
```

Khi resume, entity ở lại room với cờ `LINKDEAD` cho tới khi được kích hoạt lại (`map:ready` hoặc hết `MAP_READY_TIMEOUT_MS`, §5.4), nên người khác không thấy despawn/spawn chớp nháy. Server restart/sập: client kết nối lại như `resumed: false`, vị trí lấy từ DB (lệch ≤ 1 tile khi tắt bình thường, ≤ quãng đường của 1 chu kỳ lưu 10 s khi sập — D-02).

### 8.4 Client chủ động ngắt: gỡ ngay (D-26)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant GW as Game Gateway
    participant W as MapInstance
    participant O as Người chơi khác
    participant R as Redis
    participant API as REST API
    alt Đăng xuất
        C->>GW: socket.disconnect()
    else Đóng tab hoặc rời trang
        C->>GW: socket.disconnect() trong handler pagehide
    end
    Note over GW: Lý do client namespace disconnect, không áp dụng grace
    GW->>W: Lưu DB và gỡ entity ngay
    W-->>O: entity:despawn
    GW->>R: Xoá presence:acc, cập nhật online:chars
    opt Chỉ khi đăng xuất
        C->>API: POST /api/auth/logout với cookie dw_rt
        API->>R: SET auth:revoked:sid, TTL cố định 905 s bằng ACCESS_TOKEN_TTL_SEC cộng 5 s
        API-->>C: 204 và xoá cookie dw_rt
    end
```

### 8.5 Đăng nhập trùng: đá phiên cũ bằng `kicked` (D-10)

```mermaid
sequenceDiagram
    autonumber
    participant A as Client cũ ở trình duyệt 1
    participant B as Client mới ở trình duyệt 2
    participant GW as Game Gateway
    participant R as Redis
    participant W as MapInstance
    B->>GW: CONNECT /game cùng tài khoản
    GW->>R: Đọc presence:acc, thấy socket của A
    Note over GW: Handshake của B qua đủ bước 0 đến 9
    GW-->>A: kicked reason=LOGGED_IN_ELSEWHERE
    GW->>A: disconnect, đánh dấu socket A là superseded
    alt B chọn cùng nhân vật
        GW->>W: Chuyển entity sang socket B, không despawn
        GW-->>B: session:welcome resumed=true, map:enter reason=resume
    else B chọn nhân vật khác
        GW->>W: Lưu DB, gỡ entity cũ, despawn tới người khác
        GW-->>B: session:welcome resumed=false, map:enter reason=login
    end
    GW->>R: Ghi presence:acc với socketId của B
    A->>A: Hiện thông báo đăng nhập nơi khác, không tự kết nối lại
```

Handler `disconnect` của socket `superseded` không động tới entity, nên không bao giờ có 2 entity của cùng nhân vật hay lưu đè chéo (TC-P1-MP-10). Mọi kết nối của một tài khoản được xử lý tuần tự bằng khoá trong tiến trình theo `accountId`.

### 8.6 Phiên bị thu hồi: kick ngay (D-30)

```mermaid
sequenceDiagram
    autonumber
    participant T1 as Tab 1 đang chơi
    participant T2 as Tab 2 hoặc thiết bị khác
    participant API as REST API
    participant DB as PostgreSQL
    participant R as Redis
    participant GW as Game Gateway
    T2->>API: POST /api/auth/logout, /api/auth/reset-password, hoặc /api/auth/refresh bằng token thế hệ cũ (TOKEN_REUSE, D-43)
    API->>DB: Đánh dấu auth_sessions bị thu hồi, commit
    API->>API: Đưa sid vào PendingRevocations trong RAM, hạn 905 s tính từ sau commit (A-181)
    API->>GW: Sự kiện nội bộ SessionRevoked kèm danh sách sid
    API->>R: SET auth:revoked:sid cho từng sid, TTL 905 s bằng ACCESS_TOKEN_TTL_SEC cộng 5 s, lỗi thì ghi lại nền với TTL còn lại
    GW-->>T1: kicked reason=SESSION_REVOKED
    GW->>GW: disconnect, lưu DB và gỡ entity ngay
    T1->>T1: Xoá access token khỏi RAM, về màn Login
    opt Tab 1 cố kết nối lại bằng token cũ
        T1->>GW: CONNECT /game
        GW-->>T1: connect_error AUTH_INVALID
        T1->>API: POST /api/auth/refresh
        API-->>T1: 401 REFRESH_INVALID
    end
```

Access token hết hạn tự nhiên **không** gây kick (D-10). GĐ1 chưa có thao tác khoá tài khoản lúc đang chạy (Admin Panel GĐ8); đổi `status` trực tiếp trong DB có hiệu lực ở lần handshake/refresh kế tiếp.

### 8.7 Từ chối handshake khi bảo trì (D-14)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client người chơi
    participant ADM as Client ADMIN
    participant API as REST API
    participant GW as Game Gateway
    Note over API,GW: Server khởi động lại với MAINTENANCE_MODE=true, D-31
    C->>GW: CONNECT /game, token hợp lệ, role PLAYER
    GW-->>C: connect_error MAINTENANCE kèm nội dung bảo trì
    C->>C: Hiện màn bảo trì
    loop Mỗi 30 s
        C->>API: GET /api/public/status
        API-->>C: maintenance.active=true
    end
    C->>API: POST /api/auth/login
    API-->>C: 503 MAINTENANCE
    ADM->>GW: CONNECT /game, role ADMIN
    GW-->>ADM: session:welcome
```

---

## 8b. Chống gian lận & vi phạm (D-08)

| Biện pháp | Quy định | Mã / hệ quả |
|---|---|---|
| Không có event đặt trạng thái | Chỉ 4 event C→S: `move:input` (seq + bitmask), `map:ready` (chỉ xác nhận), `chat:send`, `time:ping`. Không event nào cho client đặt toạ độ, vận tốc, map, room, HP/KI/EXP, anim; portal do server tự phát hiện (TC-P1-AC-11/12) | event khác → `UNKNOWN_EVENT` |
| Tần suất input | token bucket mỗi socket: sức chứa 60, nạp 30 input/s (D-35) | bỏ phần thừa, `RATE_LIMITED` |
| Kích thước | ≤ 1 KB mỗi message (`maxHttpBufferSize`) | transport đóng, log `protocol_violation` mã `PAYLOAD_TOO_LARGE` (không tính vi phạm, §3.6) |
| Schema | zod `.strict()`, số nguyên có biên, chuỗi có `max` | `INVALID_PAYLOAD` |
| Thứ tự | seq tăng ngặt theo kết nối (§7.1) | `SEQ_INVALID` |
| Speedhack | ngân sách di chuyển: tổng bước ≤ số tick + 5, hàng đợi 20, ≤ 3 input/tick (D-35, §7.2) | input vượt ngân sách bị bỏ (vẫn ack); kéo dài quá 2 s → `INPUT_OVER_BUDGET` (vi phạm) |
| Khi chưa ở trong map (D-29): `readyReceived = false`, tức chưa nhận `map:ready` cho `map:enter` gần nhất (§3.4) | `move:input` bị bỏ lặng lẽ, không vi phạm, không `error`; `chat:send` và event game khác bị bỏ; `time:ping`, `map:ready` luôn nhận (§3.4) | `NOT_IN_GAME` (vi phạm) cho mọi event game khác `move:input` |
| Ngưỡng kick | 10 vi phạm / 10 s → `kicked { reason: 'PROTOCOL_VIOLATION' }`, ngắt, audit (§3.5) | — |
| Log có cấu trúc | `{ code, socketId, accountId, characterId, event }` mức `warn` | — |
| Phản hồi chuẩn | S→C `error { code, message }` cho event không ack; ack `{ ok: false, code }` cho event có ack | — |
| Giới hạn kết nối (D-28) | 10 lần/phút/tài khoản, 60 lần/phút/IP | `connect_error RATE_LIMITED` |
| Dữ liệu công khai (D-32) | spawn/snapshot chỉ có `eid` runtime, tên, tộc, cấp, ngoại hình, vị trí, anim, flags | — |

**Chat bản đồ (D-11):** tối đa 200 ký tự sau chuẩn hoá, 5 tin / 10 s, gửi cả instance, **không** lưu lịch sử ở GĐ1 (vào map không thấy tin cũ), client hiển thị dạng text thuần, không bao giờ render HTML (TC-P1-CHAT-05).

---

## 9. Rate limit tổng hợp

Thuật toán: đường nóng socket dùng bộ đếm **trong RAM theo socket/entity** (O(1), không gọi Redis mỗi message): cửa sổ trượt dạng vòng đệm N thời điểm (`chat:send`) hoặc token bucket (`move:input`, `time:ping`, `map:ready`). Kết nối socket và REST dùng **cửa sổ trượt trên Redis** key `rl:{scope}:{key}` (sorted set: `ZREMRANGEBYSCORE` + `ZCARD` + `ZADD` + `PEXPIRE` trong một script Lua). Mọi ngưỡng đọc từ env (D-17). IP lấy từ socket TCP; GĐ1 **không** tin `X-Forwarded-For` (TC-P1-AUTH-08).

| Đối tượng | Ngưỡng | Thuật toán / key | Khi vượt |
|---|---|---|---|
| `move:input` | trung bình 30 / s / socket, đợt dồn tới 60 (D-35) | RAM, token bucket (`INPUT_BUCKET_CAPACITY` = 60, nạp `INPUT_MAX_PER_SEC` = 30/s) | bỏ input, `error RATE_LIMITED`, vi phạm (≤ 1/s) |
| `map:ready` | 2 / s / socket | RAM, token bucket (`MAP_READY_BURST` = 2, nạp `MAP_READY_PER_SEC` = 2/s) | bỏ, ack `RATE_LIMITED`, vi phạm |
| `chat:send` | 5 / 10 s / nhân vật (`CHAT_RATE_COUNT`, `CHAT_RATE_WINDOW_MS`) | RAM trên PlayerEntity, vòng đệm 5 | ack `RATE_LIMITED` + `retryAfterMs`, vi phạm |
| `time:ping` | 1 / s, burst 3 | RAM, token bucket (`TIME_PING_BURST` = 3, nạp `TIME_PING_PER_SEC` = 1/s) | bỏ, `error RATE_LIMITED`, vi phạm |
| Event lạ | 0 | allowlist | `UNKNOWN_EVENT`, vi phạm |
| Kết nối socket theo IP (D-28) | 60 / phút | Redis `rl:socket_ip:{ip}` | `connect_error RATE_LIMITED` |
| Kết nối socket theo tài khoản (D-28) | 10 / phút | Redis `rl:socket_acc:{accountId}` | `connect_error RATE_LIMITED` |
| `POST /api/auth/register` | 5 / giờ / IP (`RL_REGISTER_PER_HOUR_PER_IP`) | `rl:auth_register_ip:{ip}` | 429 `RATE_LIMITED` + `Retry-After` |
| `POST /api/auth/login` | 20 / 10 phút / IP (`RL_LOGIN_PER_10MIN_PER_IP`) | `rl:auth_login_ip:{ip}` | 429 `RATE_LIMITED` |
| Khoá đăng nhập theo tài khoản (D-13, D-44) | 5 lần sai / 15 phút → khoá 15 phút (`LOGIN_MAX_FAILS`, `LOGIN_FAIL_WINDOW_MIN`, `LOGIN_LOCK_MIN`); chỉ chặn `POST /api/auth/login`, không chặn refresh và không đá socket đang mở (D-44) | `auth:fail:acc:{accountId}`, `auth:lock:acc:{accountId}`, `auth:try:acc:{accountId}` (lần thử đang verify, A-180) | 429 `TOO_MANY_ATTEMPTS` + `Retry-After` |
| `POST /api/auth/refresh` | 30 / phút / IP (`RL_REFRESH_PER_MIN_PER_IP`) | `rl:auth_refresh_ip:{ip}` | 429 `RATE_LIMITED` |
| `POST /api/auth/forgot-password` | 3 / giờ / email và 10 / giờ / IP | `rl:auth_forgot_email:{sha256(email)}`, `rl:auth_forgot_ip:{ip}` | 429 `RATE_LIMITED` (đếm cả email không tồn tại nên không lộ tài khoản) |
| `POST /api/auth/reset-password` | 10 / giờ / IP (`RL_RESET_PER_HOUR_PER_IP`) | `rl:auth_reset_ip:{ip}` | 429 `RATE_LIMITED` |
| `GET /api/public/status` | 60 / phút / IP (`RL_STATUS_PER_MIN_PER_IP`) | `rl:public_status_ip:{ip}` | 429 `RATE_LIMITED` |
| `POST /api/characters` | 10 / giờ / tài khoản (`RL_CHAR_CREATE_PER_HOUR`) | `rl:char_create_acc:{accountId}` | 429 `RATE_LIMITED` |
| `DELETE /api/characters/:id` | 10 / giờ / tài khoản (`RL_CHAR_DELETE_PER_HOUR`) | `rl:char_delete_acc:{accountId}` | 429 `RATE_LIMITED` |
| Mọi route `/api/*` khác (lưới an toàn; gồm `GET /api/dev/metrics` ở dev, `pnpm bots` đọc 1 lần/giây = 60/phút) | 300 / phút / IP (`RL_API_PER_MIN_PER_IP`) | `rl:api_ip:{ip}` | 429 `RATE_LIMITED` |
| `GET /health` | không giới hạn (D-19) | — | — |

Tài khoản bot `bot001`… dùng cho tải (D-20) đã được seed sẵn nên không vướng giới hạn đăng ký; 20 bot kết nối lại cùng lúc từ một IP vẫn dưới 60/phút (TC-P1-NET-07). Giới hạn đăng nhập 20 lần/10 phút/IP vẫn áp dụng cho bot (bot đăng nhập bằng mật khẩu), nên mỗi lần chạy tải đặt `RL_LOGIN_PER_10MIN_PER_IP=1000` ([ARCHITECTURE.md](ARCHITECTURE.md) mục 15.2).

---

## 10. REST API GĐ1

### 10.1 Quy ước chung

- Body JSON, tối đa 16 KB (`express.json({ limit: '16kb' })`), validate bằng `ZodValidationPipe` với schema `.strict()` trong `@dw/shared` (thừa trường như `role`, `gold`, `x` → 400, TC-P1-AUTH-04, TC-P1-CHAR-06). Schema REST theo cùng luật viết schema của §3.4: mọi chuỗi có `.max()` hoặc độ dài cố định.
- Xác thực: `Authorization: Bearer <accessToken>`; guard kiểm chữ ký HS256, `exp`, danh sách chờ `PendingRevocations` trong RAM (sid vừa thu hồi mà key Redis chưa ghi xong, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-181; vừa khởi động mà danh sách chưa nạp lại xong từ DB thì access token có `iat` ≤ lúc khởi động → 503 `SERVICE_UNAVAILABLE`), rồi Redis `auth:revoked:sid:{sid}`. Access token chỉ giữ trong RAM của tab ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-48).
- Phong bì lỗi (mọi lỗi, không có stack trace):

```ts
export interface ApiError { error: { code: ApiErrorCode; message: string; details?: { fields?: Record<string, string[]> } } }
// { "error": { "code": "VALIDATION_FAILED", "message": "Dữ liệu không hợp lệ",
//              "details": { "fields": { "password": ["Mật khẩu phải từ 8 đến 128 ký tự"] } } } }
```

### 10.2 Bảng ánh xạ mã trạng thái

| HTTP | `error.code` | Khi nào |
|---|---|---|
| 400 | `VALIDATION_FAILED` | body/params trượt zod (kèm `details.fields`); mật khẩu > 128 ký tự bị chặn **trước** khi hash |
| 400 | `INVALID_JSON` | body không phải JSON hợp lệ |
| 400 | `TERMS_NOT_ACCEPTED` | `acceptTerms` thiếu hoặc khác `true`: mọi lỗi zod có ở trường `acceptTerms` trả mã này thay cho `VALIDATION_FAILED` (kèm `details.fields` như `VALIDATION_FAILED`) |
| 400 | `NAME_INVALID`, `NAME_RESERVED` | `NAME_INVALID`: tên nhân vật sai luật D-15 (3–16 code point sau NFC + trim, ngoài bộ chữ, hoặc sai sau lowercase); `NAME_RESERVED`: tên cấm D-42 (khớp nguyên tên dành riêng sau khi gấp, hoặc chứa từ Danh sách A của [LEGAL.md](LEGAL.md)). Cả hai do `toCharacterName` trả ([DATABASE.md](DATABASE.md) mục 11.5) |
| 400 | `CONFIRM_NAME_MISMATCH` | `confirmName` không khớp tên nhân vật |
| 400 | `RESET_TOKEN_INVALID` | token đặt lại mật khẩu sai, hết hạn hoặc đã dùng |
| 401 | `AUTH_INVALID` | thiếu/sai Bearer, `sid` đã thu hồi |
| 401 | `AUTH_EXPIRED` | access token hết hạn → client refresh rồi gọi lại đúng 1 lần (client làm như vậy với cả `AUTH_INVALID`; lần gọi lại vẫn 401 thì coi là mất phiên, về Login) |
| 401 | `INVALID_CREDENTIALS` | "Sai tài khoản hoặc mật khẩu" (giống nhau cho tài khoản không tồn tại) |
| 401 | `REFRESH_INVALID` | cookie thiếu, sai định dạng hoặc MAC sai (không thu hồi gì); phiên hết hạn hoặc đã thu hồi; token thế hệ cũ bị dùng lại (thu hồi cả phiên, D-43). Luôn kèm xoá cookie |
| 403 | `ACCOUNT_BANNED` | tài khoản `BANNED` (chỉ trả khi mật khẩu đúng hoặc phiên hợp lệ) |
| 403 | `ORIGIN_FORBIDDEN` | `Origin` không hợp lệ ở endpoint dùng cookie (§11.5) |
| 403 | `FORBIDDEN` | đúng phiên nhưng thiếu quyền |
| 404 | `NOT_FOUND` | route không tồn tại, kể cả route dev khi đang tắt |
| 404 | `CHARACTER_NOT_FOUND` | không tồn tại, đã xoá, hoặc thuộc tài khoản khác (chống IDOR, TC-P1-CHAR-11) |
| 409 | `USERNAME_TAKEN`, `EMAIL_TAKEN` | trùng (so username dạng lowercase, email lowercase); 10 request song song chỉ 1 thành công nhờ unique index |
| 409 | `TERMS_OUTDATED` | `termsVersion` khác bản hiện hành |
| 409 | `NAME_TAKEN` | trùng tên sau chuẩn hoá lowercase NFC (D-15) |
| 409 | `CHARACTER_LIMIT` | đã có `MAX_CHARACTERS_PER_ACCOUNT` = 3 nhân vật còn sống |
| 413 | `PAYLOAD_TOO_LARGE` | body > 16 KB |
| 429 | `RATE_LIMITED` | vượt rate limit IP/tài khoản/email; header `Retry-After` (giây) |
| 429 | `TOO_MANY_ATTEMPTS` | tài khoản đang bị khoá đăng nhập (D-13; `Retry-After` = thời gian khoá còn lại), hoặc số lần sai trong cửa sổ cộng số lần thử song song còn đang verify đã bằng `LOGIN_MAX_FAILS` (chưa có khoá; `Retry-After: 2`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-180); thông báo chung "Thử lại sau ít phút" + `Retry-After` |
| 500 | `INTERNAL` | lỗi không lường trước |
| 503 | `MAINTENANCE` | `MAINTENANCE_MODE=true` và không phải `ADMIN` (D-14): `register` (luôn bị chặn vì tài khoản mới là `PLAYER`), `login`, `refresh` (không xoay token, không `Set-Cookie`, D-43) |
| 503 | `SERVICE_UNAVAILABLE` | Redis hoặc PostgreSQL không sẵn sàng ở route cần chúng (fail-closed, [ARCHITECTURE.md](ARCHITECTURE.md) mục 11.3, AR-12); cả khi `login` verify mật khẩu xong quá hạn giữ chỗ ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-180) hoặc route có Bearer nhận access token cấp trước lúc server khởi động mà danh sách phiên đã thu hồi chưa nạp lại xong (A-181); client hiện "Máy chủ đang bận, thử lại sau" và không tự đăng xuất |

Để khoá tài khoản không thành kênh dò tài khoản, đăng nhập sai với tên/email **không tồn tại** cũng được đếm vào bộ đếm giả lập `auth:fail:acc:nx:{sha256(loginKey)}` (`loginKey` = chuỗi đăng nhập đã trim + lowercase); đủ `LOGIN_MAX_FAILS` lần thì đặt `auth:lock:acc:nx:{sha256(loginKey)}` trong `LOGIN_LOCK_MIN` phút và trả 429 `TOO_MANY_ATTEMPTS` kèm `Retry-After` y như tài khoản thật; lần thử đang verify cũng được giữ chỗ ở `auth:try:acc:nx:{sha256(loginKey)}` như tài khoản thật ([DATABASE.md](DATABASE.md) mục 10.1).

### 10.3 Kiểu dữ liệu dùng chung

```ts
export interface AccountDto { id: string; username: string; email: string; role: AccountRole }
export interface AuthResponse { accessToken: string; account: AccountDto }
export interface CharacterSummary { id: string; name: string; race: Race; level: number; appearance: Appearance; mapId: string; createdAt: string }
export interface AnnouncementDto { id: string; kind: 'MAINTENANCE' | 'EVENT'; title: string; body: string; startsAt: string | null; endsAt: string | null }   // body = announcements.body, văn bản thuần
```

### 10.4 Cookie refresh `dw_rt` (D-12)

| Thuộc tính | Giá trị |
|---|---|
| Giá trị | `v1.{sid}.{gen}.{nonce}.{mac}` (D-43, định dạng ở bảng dưới), 129–138 ký tự ASCII; DB chỉ lưu SHA-256 hex của cả chuỗi (`refreshTokenHash`) và `currentGen` |
| Cờ | `HttpOnly`; `SameSite=Strict`; `Secure` khi `COOKIE_SECURE=true` (bắt buộc ở production); `Path=/api/auth` |
| "Ghi nhớ đăng nhập" | `Max-Age` = thời gian còn lại của phiên, `floor((expiresAt − now) / 1000)` giây: lúc đăng nhập bằng `REFRESH_TTL_REMEMBER_DAYS` × 86 400 (30 ngày), các lần xoay sau nhỏ dần vì `expiresAt` là hạn tuyệt đối, không gia hạn ([DATABASE.md](DATABASE.md) mục 4.1) |
| Không ghi nhớ | cookie phiên (không `Max-Age`/`Expires`); server tự hết hạn sau `REFRESH_TTL_SESSION_HOURS` = 12 giờ |
| Xoay vòng | mỗi lần refresh **thành công** cấp cookie mới cùng kiểu bền/phiên với phiên gốc, `gen` tăng 1; DB chỉ giữ `currentGen` và hash của token hiện hành (D-43). Refresh trả 403/503 không có `Set-Cookie`, token cũ vẫn dùng được |
| Xoá | `dw_rt=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Strict` |

Định dạng `dw_rt` (D-43): 5 phần nối bằng dấu chấm, `v1.{sid}.{gen}.{nonce}.{mac}`.

| Phần | Quy định |
|---|---|
| `v1` | Tiền tố phiên bản định dạng. Đổi định dạng thì tăng số; tiền tố lạ bị từ chối như MAC sai |
| `sid` | `auth_sessions.id` (cũng là claim `sid` của JWT), UUID chữ thường 36 ký tự có gạch nối |
| `gen` | Thế hệ: số nguyên thập phân 0..2147483647, không có số 0 thừa ở đầu. Token cấp lúc đăng ký/đăng nhập có `gen = 0`, mỗi lần xoay tăng 1 |
| `nonce` | 32 byte ngẫu nhiên (`crypto.randomBytes`), base64url không padding, 43 ký tự |
| `mac` | `HMAC-SHA256(REFRESH_TOKEN_SECRET, sid + '\|' + gen + '\|' + nonce)` trên chuỗi UTF-8 (`gen` viết đúng như trong token), base64url không padding, 43 ký tự; server so bằng `crypto.timingSafeEqual` |

Server kiểm định dạng và MAC **trước** khi đọc DB. Regex, hàm cấp và hàm kiểm: [DATABASE.md](DATABASE.md) mục 4.1.

### 10.5 Endpoint

**`POST /api/auth/register`** — không cần auth; kiểm `Origin` nếu có; 5/giờ/IP.

```ts
export interface RegisterRequest { username: string; email: string; password: string; acceptTerms: true; termsVersion: string }
export const RegisterRequestSchema = z.object({
  username: z.string().regex(/^[a-z0-9_]{4,20}$/),               // MASTER_SPEC Phần 3: 4–20 ký tự [a-z0-9_], luôn chữ thường (chữ hoa → VALIDATION_FAILED, không tự đổi); username_normalized = username, unique (DATABASE.md mục 4.1)
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
  acceptTerms: z.literal(true),
  termsVersion: z.string().min(1).max(32),
}).strict();
```

→ `201 AuthResponse` + `Set-Cookie dw_rt` (cookie phiên): đăng ký xong là đăng nhập luôn. Lỗi: 400 `VALIDATION_FAILED`/`TERMS_NOT_ACCEPTED`, 409 `USERNAME_TAKEN`/`EMAIL_TAKEN`/`TERMS_OUTDATED`, 429, 503 `MAINTENANCE`.

**`POST /api/auth/login`** — không cần auth; kiểm `Origin` nếu có; 20/10 phút/IP + khoá theo tài khoản (D-13).

```ts
export interface LoginRequest { login: string; password: string; rememberMe: boolean }   // login = username hoặc email (có '@')
// → 200 AuthResponse + Set-Cookie dw_rt
```

Thứ tự: rate limit IP → giữ chỗ lần thử, nguyên tử trong một script Lua: đang khoá → 429 `TOO_MANY_ATTEMPTS` + thời gian khoá còn lại; số lần sai trong cửa sổ cộng số lần thử đang verify đã bằng 5 → 429 `TOO_MANY_ATTEMPTS` + `Retry-After: 2`; không thì tăng `auth:try:acc` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-180) → argon2id verify (luôn chạy hash giả khi không có tài khoản để thời gian phản hồi tương đương, TC-P1-AUTH-06; xong quá 20 s sau lúc giữ chỗ thì bỏ kết quả, không đụng bộ đếm, 503 `SERVICE_UNAVAILABLE`) → trả chỗ, và sai: tăng `auth:fail:acc`, lần sai thứ 5 thì đặt `auth:lock:acc` 15 phút, trả 401 `INVALID_CREDENTIALS` → đúng: reset bộ đếm sai (lần đúng không bao giờ bị tính là sai, kể cả khi chạy song song với lần sai) → `BANNED` 403 → bảo trì và không phải `ADMIN` 503 → tạo `auth_sessions` + `last_login_at` trong một transaction chỉ ghi khi `password_hash` vẫn là hash vừa verify (đặt lại mật khẩu commit giữa chừng → 401 `INVALID_CREDENTIALS`, không tạo phiên, A-182) → ghi audit đăng nhập thành công/thất bại.

**`POST /api/auth/refresh`** — cookie `dw_rt`; `Origin` **bắt buộc** thuộc `CORS_ORIGINS`; 30/phút/IP.

```ts
export type RefreshResponse = AuthResponse;   // trả cả account để tab phát hiện tài khoản đã đổi (D-27)
```

→ 200 `AuthResponse` + `Set-Cookie dw_rt` mới (rotation). Server xử lý đúng thứ tự sau (D-43; giả mã: [DATABASE.md](DATABASE.md) mục 4.1):

1. Rate limit IP (429 `RATE_LIMITED`), kiểm `Origin` (403 `ORIGIN_FORBIDDEN`).
2. Thiếu cookie, sai định dạng §10.4 hoặc MAC sai → 401 `REFRESH_INVALID`, xoá cookie, **không** thu hồi phiên nào (để kẻ thứ ba không giả token mà đá phiên của người khác).
3. Đọc `auth_sessions` theo `sid`: không có, đã thu hồi hoặc đã quá `expiresAt` → 401 `REFRESH_INVALID`, xoá cookie.
4. `gen < currentGen`, tức token của phiên đã bị xoay qua (cách bao nhiêu thế hệ cũng vậy) bị trình lại → coi là đánh cắp (D-12, D-43): thu hồi cả phiên (họ token = một `sid`, `revokeReason = TOKEN_REUSE`), ghi audit `auth.refresh.reuse_detected`, đặt `auth:revoked:sid:{sid}` (TTL cố định 905 s), kick socket của `sid` (`SESSION_REVOKED`, D-30), 401 `REFRESH_INVALID`, xoá cookie. Từ đó token mới nhất của phiên cũng nhận 401.
5. `gen > currentGen`, hoặc SHA-256 của token khác `refreshTokenHash` (chỉ xảy ra khi lộ `REFRESH_TOKEN_SECRET`) → 401 `REFRESH_INVALID`, xoá cookie, không thu hồi, log `warn`.
6. Tài khoản `BANNED` → 403 `ACCOUNT_BANNED`; `MAINTENANCE_MODE=true` và role khác `ADMIN` → 503 `MAINTENANCE` (cùng thứ tự với login). Hai nhánh này **không** xoay token và không có `Set-Cookie`: hết bảo trì hoặc được gỡ cấm thì chính token đó vẫn refresh được (D-43). "Khoá tài khoản" của D-43 chỉ là `BANNED`; khoá tạm đăng nhập `auth:lock:acc` (D-13) không chặn refresh và không đá người đang chơi (D-44).
7. Compare-and-swap `currentGen` → `currentGen + 1` cùng hash của token mới; thua (một request khác mang đúng token này đã xoay trước) → xử lý như bước 4.
8. 200 + `Set-Cookie dw_rt` mang `gen` mới; `Max-Age` theo §10.4 (thời gian còn lại của phiên).

Không có khoảng ân hạn; client tuần tự hoá refresh giữa các tab bằng `navigator.locks` + promise single-flight trong mỗi tab nên không bao giờ gửi cùng một token hai lần. Client không bao giờ tự huỷ refresh theo hẹn giờ (QA-P1-14, §2.4): phản hồi tới muộn bao lâu cũng được nhận (tới sau khi phiên của tab đã đổi thì là kết quả cũ, không ghi đè phiên hiện tại; đăng nhập, đăng ký và đăng xuất chờ refresh đang chạy, tối đa 15 s, §2.4). Hạn chế đã biết: nếu phản hồi refresh bị mất trên đường (lỗi mạng thật sau khi server đã xoay, trình duyệt chưa nhận cookie mới), lần refresh sau bị coi là dùng lại; client nhận 401 `REFRESH_INVALID` và về Login với thông báo `SESSION_EXPIRED` ("Phiên đăng nhập đã kết thúc"), không bao giờ là "Máy chủ đang gặp sự cố" ([ASSUMPTIONS.md](ASSUMPTIONS.md) Q-22). Lỗi hạ tầng: 503 `SERVICE_UNAVAILABLE` (§10.2).

**`POST /api/auth/logout`** — cookie `dw_rt` (Bearer nếu gửi kèm thì bị bỏ qua: phiên luôn lấy từ cookie sau khi kiểm MAC); `Origin` bắt buộc; không giới hạn riêng (lưới 300/phút/IP). Thu hồi phiên hiện tại (lấy `sid` từ cookie sau khi kiểm MAC; MAC sai thì không thu hồi gì, D-43), `auth:revoked:sid:{sid}` (TTL = `ACCESS_TOKEN_TTL_SEC` + 5 s = 905 s, cố định — luôn ≥ thời hạn còn lại của mọi access token đã cấp cho `sid`, kể cả token cấp ở lần refresh gần nhất và lệch đồng hồ 5 s; không tính từ token gửi kèm), kick socket còn mở của `sid` (D-30), xoá cookie → luôn `204` (idempotent, kể cả cookie đã hỏng).

**`POST /api/auth/forgot-password`** — `{ email: string }`; 3/giờ/email, 10/giờ/IP → **luôn** `200 { "ok": true }` dù email có tồn tại hay không. Có tài khoản thì tạo token 256 bit (DB lưu SHA-256, hạn `RESET_TOKEN_TTL_MIN` = 30 phút, dùng 1 lần — D-13) và gửi mail chứa `${PUBLIC_APP_URL}/reset-password?token=…` (Mailpit ở dev). Mỗi yêu cầu mới vô hiệu mọi token chưa dùng trước đó của cùng tài khoản (đặt `usedAt = now()`, trong transaction khoá dòng tài khoản nên cả khi nhiều yêu cầu đồng thời, A-182), nên chỉ link trong email mới nhất còn dùng được; link cũ trả 400 `RESET_TOKEN_INVALID` ([DATABASE.md](DATABASE.md) mục 4.1). Phản hồi `200 { ok: true }` được trả ngay sau bước rate limit; việc tra tài khoản, tạo token và gửi SMTP chạy nền (không `await` trong request) để thời gian phản hồi như nhau dù email có tồn tại hay không.

**`POST /api/auth/reset-password`** — `{ token: string (43 ký tự base64url), newPassword: string (8–128) }`; 10/giờ/IP → `200 { "ok": true }`, đánh dấu token đã dùng, thu hồi **mọi** phiên của tài khoản (mỗi `sid` một key `auth:revoked:sid:{sid}`, TTL cố định 905 s như logout) và kick mọi socket (`SESSION_REVOKED`, D-30). Lỗi: 400 `RESET_TOKEN_INVALID`/`VALIDATION_FAILED`, 429.

**`GET /api/auth/me`** — Bearer → `200 { account: AccountDto }`; 401 `AUTH_INVALID`/`AUTH_EXPIRED`.

**`GET /api/public/status`** — không cần auth; 60/phút/IP; `Cache-Control: no-store`.

```ts
export interface PublicStatusResponse {
  maintenance: { active: boolean; message: string | null; startsAt: string | null; endsAt: string | null }; // active = MAINTENANCE_MODE
  announcements: AnnouncementDto[];   // đang hiệu lực, từ bảng announcements (D-14), sắp theo priority rồi createdAt giảm dần, tối đa 10 (DATABASE.md mục 11.2)
  serverTime: number;                 // epoch ms
  protocolVersion: number;            // 1
  minClientVersion: string;           // MIN_CLIENT_VERSION, ví dụ "0.1.0"
}
```

**`GET /api/public/terms`** — không cần auth → `200 { version: string; contentMarkdown: string }` từ `server_settings` (`terms.version`, `terms.content`); client render markdown **không** cho phép HTML thô; `Cache-Control: public, max-age=300`; `server_settings['terms']` thiếu hoặc sai dạng → 500 `INTERNAL`.

**`GET /api/characters`** — Bearer → `200 { characters: CharacterSummary[]; maxCharacters: number }`, chỉ nhân vật còn sống của tài khoản, sắp theo `createdAt` tăng dần.

**`POST /api/characters`** — Bearer; 10/giờ/tài khoản.

```ts
export interface CreateCharacterRequest { name: string; race: Race; appearance: Appearance }
export const CreateCharacterRequestSchema = z.object({
  name: z.string().max(64), // chặn thô trước chuẩn hoá (> 64 code unit → VALIDATION_FAILED); NFC + trim, độ dài 3–16 code point, bộ chữ và tên cấm ở toCharacterName → NAME_INVALID / NAME_RESERVED (DATABASE.md mục 11.5, D-15, D-42)
  race: z.enum(['HUMAN', 'SPIRIT', 'BLOOD']),
  appearance: z.object({ gender: z.enum(['MALE', 'FEMALE']), // bắt buộc, thiếu hoặc sai → 400 VALIDATION_FAILED (D-40)
                         hairStyle: z.number().int().min(0).max(3), hairColor: z.number().int().min(0).max(3),
                         outfitColor: z.number().int().min(0).max(2) }).strict(),
}).strict();
// → 201 { character: CharacterSummary }; chỉ số khởi đầu do server cấp từ race/races.ts (D-15)
```

Sau zod, route gọi `toCharacterName(body.name)` và dùng `value.name`, `value.nameNormalized` khi tạo. Lỗi: 400 `VALIDATION_FAILED` (body sai kiểu, thiếu hoặc thừa trường, hoặc `name` dài hơn 64 code unit)/`NAME_INVALID`/`NAME_RESERVED` (theo `code` của `toCharacterName`), 409 `NAME_TAKEN`/`CHARACTER_LIMIT` (kiểm trong transaction nên request song song không vượt 3), 429.

**`DELETE /api/characters/:id`** — Bearer; 10/giờ/tài khoản; body `{ confirmName: string }` so khớp chính xác với tên sau NFC + trim. Xoá mềm (`deletedAt`, giải phóng tên ngay, D-15), ghi audit, rồi nếu nhân vật đang online: `kicked CHARACTER_DELETED`, gỡ entity (lần lưu cuối trả `'gone'`, [DATABASE.md](DATABASE.md) mục 11.4) → `204`. Lỗi: 404 `CHARACTER_NOT_FOUND`, 400 `CONFIRM_NAME_MISMATCH`, 429.

**`GET /health`** (đường dẫn gốc, không `/api`, D-19) — không auth, không giới hạn → `200` khi DB và Redis đều up, `503` nếu không.

```ts
export interface HealthResponse { status: 'ok' | 'degraded'; db: 'up' | 'down'; redis: 'up' | 'down'; uptimeSec: number; version: string }
```

**Công cụ dev** — module chỉ được đăng ký khi `NODE_ENV=development` **và** `DEV_TOOLS=true`; ngược lại route không tồn tại → `404 NOT_FOUND` như mọi đường dẫn lạ (D-16, D-19).

```ts
// POST /api/dev/characters/:id/stats — Bearer; chủ nhân vật hoặc ADMIN (khác → 404 CHARACTER_NOT_FOUND)
export interface DevSetStatsRequest { hp?: number; ki?: number; exp?: string }   // ít nhất 1 trường
export const DevSetStatsRequestSchema = z.object({
  hp: z.number().int().min(0).optional(),            // kẹp về [0, hpMax]
  ki: z.number().int().min(0).optional(),            // kẹp về [0, kiMax]
  exp: z.string().regex(/^\d{1,19}$/)
    .refine((s) => BigInt(s) <= 9_223_372_036_854_775_807n, 'exp vượt bigint').optional(), // BigInt ≥ 0, ≤ max bigint PostgreSQL; cấp tính lại theo bảng EXP
}).strict();
// → 200 { stats: PlayerStatsPayload } sau khi đã lưu DB; nhân vật đang online: sửa entity trước, đặt dirty, đẩy player:stats ngay rồi lưu qua PersistenceService (single-flight); offline: ghi thẳng DB (ARCHITECTURE.md mục 12); lưu lỗi → 503 SERVICE_UNAVAILABLE
//   (và entity:update nếu đổi cấp), ghi audit 'dev.stats.set'

// GET /api/dev/metrics?clients=0|1 — không cần Bearer (header Authorization nếu có thì bị bỏ qua); chỉ tồn tại khi
// NODE_ENV=development và DEV_TOOLS=true (ngược lại 404 NOT_FOUND); Cache-Control: no-store; đi qua lưới an toàn api_ip
// (mục 9); query sai hoặc thừa khoá → 400 VALIDATION_FAILED; GET không đổi trạng thái (không làm lệch cửa sổ của dòng
// log `metrics`). P1-35; cửa sổ và bộ đếm: ASSUMPTIONS.md A-358..A-360.
export const DevMetricsQuerySchema = z.object({ clients: z.enum(['0', '1']).optional() }).strict();
export interface DevMetricsResponse {   // zod: DevMetricsResponseSchema (.strict())
  sampledAt: string;                    // ISO
  windowMs: number;                     // cửa sổ trượt ≈ 10 s: từ bản chụp cũ nhất của vòng đệm 11 bản (mỗi bản cách ≥ 1 s); vừa khởi động thì ngắn hơn
  tickHz: number;                       // tick đã chạy trong cửa sổ ÷ giây, không tính tick bị bỏ (A-207), làm tròn 0.1
  tickMs: { p50: number; p95: number; p99: number };   // nearest-rank trên 200 tick gần nhất
  tickCounts: { ran: number; skipped: number; slow: number; overrun: number };   // trong cửa sổ; slow > 25 ms, overrun > 50 ms
  sockets: number; rooms: number; entitiesByRoom: Record<string, number>;   // key: 'map:dawn_village:1'; chỉ khu có người
  bytesSent: { total: number; perClientPerSec: number };   // S→C; total từ lúc khởi động; perClientPerSec = byte ÷ client-giây trong cửa sổ, làm tròn 0.1
  bytesRecv: { total: number; perClientPerSec: number };   // C→S, cùng định nghĩa
  inputQueueDepthP95: number;           // trong cửa sổ: độ sâu hàng đợi input (mục 7.2) ngay trước mô phỏng, entity ACTIVE đã gửi map:ready
  inputQueueDropped: number;            // trong cửa sổ: input bị bỏ vì tràn hàng đợi (D-35)
  snapshotsSkipped: number;             // trong cửa sổ: snapshot bị bỏ vì bộ đệm ghi > SNAPSHOT_BACKPRESSURE_PACKETS (mục 6.5)
  process: { rssBytes: number; heapUsedBytes: number; cpuUserUs: number; cpuSystemUs: number };   // CPU cộng dồn từ lúc khởi động
  totals: DevMetricsTotals;             // cộng dồn từ lúc khởi động; client trừ hai mẫu bằng diffDevMetricsTotals (@dw/shared)
  clients?: Array<{ eid: number; connectedMs: number; bytesSent: number; bytesRecv: number; packetsSent: number; packetsRecv: number }>;   // chỉ khi ?clients=1; socket đang mở
}
export interface DevMetricsTotals {
  monoMs: number;                       // đồng hồ đơn điệu của server, chỉ để trừ hai mẫu
  ticksRan: number; ticksSkipped: number; ticksSlow: number; ticksOverrun: number;
  bytesSent: number; bytesRecv: number; packetsSent: number; packetsRecv: number;
  clientMs: number;                     // tổng thời gian kết nối (ms) của mọi socket đã đo: mẫu số của perClientPerSec
  snapshotsSkipped: number; inputQueueDropped: number;
  inputQueueDepthCounts: number[];      // INPUT_QUEUE_MAX + 1 phần tử: [i] = số lần hàng đợi sâu đúng i
}
```

Byte theo định nghĩa ở mục 6.7 (`engineFrameBytes`), đếm từ sự kiện `connection` của namespace `/game` (gói CONNECT hai chiều không tính); `clients[].eid` trùng `session:welcome.you.eid`. Số đo byte và độ sâu hàng đợi chỉ có ở `NODE_ENV=development` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-359).

---

## 11. Bảo mật giao thức

### 11.1 Chống replay

- Input: seq tăng dần theo từng kết nối, seq cũ/trùng bị bỏ (§7.1); đặt lại khi kết nối lại nên không dùng lại được input của kết nối trước.
- Refresh token: xoay vòng mỗi lần dùng; token có MAC đúng thuộc bất kỳ thế hệ cũ nào (`gen < currentGen`) bị trình lại → thu hồi cả họ token và kick socket (D-12, D-43), không có khoảng ân hạn; MAC sai chỉ trả 401, không thu hồi (§10.5). Token đặt lại mật khẩu dùng một lần, hạn 30 phút (D-13).
- Thao tác vật phẩm/tiền tệ từ GĐ3 mang `requestId` (UUID v4) lưu Redis `idem:{requestId}` 5 phút: lặp lại thì trả nguyên kết quả cũ, không thực hiện lại (chi tiết [DATABASE.md](DATABASE.md)).

### 11.2 Server là nguồn sự thật duy nhất

Server không bao giờ nhận vị trí, vận tốc, sát thương, kết quả, chỉ số hay thời gian mô phỏng từ client. Animation do server suy ra bằng `deriveAnim(state)`; chủng tộc, cấp, chỉ số khởi đầu do server cấp (D-15); danh tính người gửi chat lấy từ phiên. `clientTime` chỉ được phản hồi lại.

### 11.3 Danh tính & phân quyền

- JWT cố định `HS256`, từ chối `alg: none` và thuật toán khác; production thiếu `JWT_ACCESS_SECRET` thì server từ chối khởi động (D-03).
- Refresh token ký HMAC-SHA256 bằng `REFRESH_TOKEN_SECRET`, khoá riêng không dùng chung với `JWT_ACCESS_SECRET`; production thiếu thì server từ chối khởi động (D-17, D-43). MAC được so bằng `timingSafeEqual` trước mọi truy vấn DB (§10.4).
- Role cho quyết định quan trọng (bảo trì, ADMIN) đọc lại từ DB ở handshake, không dựa vào claim có thể cũ 15 phút.
- `socket.data` (`accountId`, `characterId`, `eid`) chỉ được gán bởi middleware handshake; handler không bao giờ đọc định danh từ payload.

### 11.4 Làm sạch chat

`normalizeChatText` ở `packages/shared/src/protocol/chat-text.ts`, chạy ở cả client (trước khi gửi) và server (nguồn sự thật):

```ts
export function normalizeChatText(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\r\n\t]/g, ' ')                 // xuống dòng → khoảng trắng
    .replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '')    // ký tự điều khiển, zero-width, đảo chiều RTL/LTR, surrogate lẻ (A-352)
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')       // tối đa 2 dấu kết hợp liên tiếp (chống zalgo)
    .replace(/\s+/g, ' ')
    .trim();
}
export const chatLength = (s: string): number => [...s].length;   // đếm theo code point
```

Rỗng → `CHAT_EMPTY`; > 200 → `CHAT_TOO_LONG` (D-11). Không lọc từ ngữ ở GĐ1 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-10). Hiển thị luôn là text thuần: React render chuỗi (cấm `dangerouslySetInnerHTML`), Phaser `Text` không bật parse thẻ; tên nhân vật/announcement cũng hiển thị như vậy.

### 11.5 Origin, CSRF và CORS

- REST CORS: `origin: CORS_ORIGINS` (dev `http://localhost:5173,http://127.0.0.1:5173`, D-06), `credentials: true`, methods `GET, POST, DELETE`, headers `Content-Type, Authorization`, `exposedHeaders: ['Retry-After']`, `maxAge: 600`.
- Endpoint đọc cookie (`/api/auth/refresh`, `/api/auth/logout`): header `Origin` **bắt buộc** và phải thuộc `CORS_ORIGINS`, thiếu hoặc lạ → 403 `ORIGIN_FORBIDDEN` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-46), lớp thứ hai bên cạnh `SameSite=Strict` (TC-P1-SEC-02). `register`/`login` (chỉ đặt cookie) từ chối khi có `Origin` lạ, cho qua khi thiếu `Origin` (bot, supertest).
- Socket: CORS không áp dụng cho WebSocket nên `allowRequest` tự kiểm: có `Origin` mà không thuộc `CORS_ORIGINS` → từ chối HTTP 403; thiếu `Origin` (client Node như bot tải) → cho qua vì vẫn phải có JWT.
- `helmet` bật mặc định (`X-Content-Type-Options`, chống iframe), tắt `X-Powered-By` (TC-P1-SEC-03). Trang `/reset-password` của client đặt `Referrer-Policy: no-referrer` và xoá `token` khỏi URL bằng `history.replaceState` ngay sau khi đọc.

### 11.6 Không để lộ bí mật trong log

`nestjs-pino` cấu hình `redact` (thay bằng `[REDACTED]`): `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `req.body.password`, `req.body.newPassword`, `req.body.token`, `*.accessToken`, `handshake.auth.token`. Không log nội dung chat, không log payload vi phạm đầy đủ (chỉ mã + đường dẫn lỗi zod), không log email trong log vi phạm. Phản hồi lỗi không chứa stack, SQL hay đường dẫn file (TC-P1-SEC-04).

---

## 12. Event dự kiến các giai đoạn sau

Tên đã đặt sẵn, payload chỉ là phác thảo; mỗi giai đoạn chốt chi tiết trong bản cập nhật tài liệu này. Nguyên tắc chung: client chỉ gửi **ý định**; thao tác vật phẩm/tiền tệ/giao dịch luôn mang `requestId` (UUID) để idempotent; server trả **diff có thẩm quyền** (`inv:changed`, `trade:state`…) sau khi transaction DB đã commit.

| GĐ | Event | Chiều | Payload phác thảo | Ghi chú |
|---|---|---|---|---|
| 2 | `combat:attack` | C→S | `{ attackSeq }` | server kiểm cooldown, tầm đánh, mục tiêu; không nhận sát thương từ client |
| 2 | `combat:hit` | S→C | `{ hits: [{ attackerEid, targetEid, damage, crit, miss }] }` | gộp theo tick, chỉ trong AOI |
| 2 | `entity:hp` | S→C | `{ eid, hp, hpMax }` | thanh máu trên đầu |
| 2 | `entity:die` | S→C | `{ eid, killerEid? }` | anim `DIE` |
| 2 | `player:revive` | C→S (ack) | `{ mode: 'here' hoặc 'town' }` | thành công → `map:enter reason=respawn` |
| 2 | `entity:spawn` với `kind: 'monster'` | S→C | thêm `templateId`, `hp`, `hpMax` | quái dùng chung luồng spawn/snapshot |
| 2 | `player:exp` | S→C | `{ gained, exp, level, levelUp }` (BigInt dạng chuỗi) | kèm `player:stats` khi lên cấp |
| 3 | `inv:snapshot` | S→C | `{ capacity, items, equipped }` | khi vào game |
| 3 | `inv:use`, `inv:equip`, `inv:unequip`, `inv:drop`, `inv:sell`, `inv:lock`, `inv:sort`, `inv:move` | C→S (ack) | `{ requestId, itemId, slot?, quantity? }` | hàng đợi tuần tự theo nhân vật; optimistic lock `version` |
| 3 | `inv:changed` | S→C | `{ requestId?, changes: [{ itemId, op, item? }], gold? }` | diff có thẩm quyền |
| 3 | `loot:spawn` | S→C | `{ loots: [{ lootId, x, y, templateId, ownerEid?, expiresAt }] }` | đồ rơi chỉ ở RAM |
| 3 | `loot:pickup` | C→S (ack) | `{ requestId, lootId }` | server kiểm khoảng cách, tạo `item_instances` trong transaction |
| 4 | `npc:interact`, `npc:choose` | C→S (ack) | `{ npcEid }`, `{ npcEid, nodeId, choiceId }` | server kiểm khoảng cách |
| 4 | `npc:dialog` | S→C | `{ npcEid, nodeId, text, choices }` | |
| 4 | `shop:open`, `shop:buy`, `shop:sell` | S→C / C→S (ack) | `{ shopId, items }` / `{ requestId, shopId, itemTemplateId hoặc itemId, quantity }` | tiền trừ bằng update có điều kiện |
| 4 | `quest:list`, `quest:accept`, `quest:progress`, `quest:complete`, `quest:abandon` | S→C và C→S | `{ quests }`, `{ requestId, questId }`, `{ questId, progress }` | phần thưởng do server trao |
| 5 | `skill:cast` | C→S | `{ castSeq, skillId, targetEid?, dir? }` | server kiểm có kỹ năng, KI, cooldown, mục tiêu, khoảng cách |
| 5 | `skill:learn`, `skill:cooldowns` | C→S (ack) / S→C | `{ requestId, skillId }` / `{ cooldowns: [skillId, readyAtTick][] }` | |
| 5 | `pet:summon`, `pet:command`, `pet:stats` | C→S / C→S / S→C | `{ }`, `{ mode }`, `{ level, hp, ki }` | sát thương đệ tử theo luật server |
| 5 | `boss:spawned`, `boss:phase`, `boss:ranking`, `boss:defeated` | S→C | `{ bossEid, mapId }`, `{ phase }`, `{ top: [{ name, damage }] }`, `{ rewards }` | phần thưởng do server xác định |
| 5 | `player:transform` | C→S (ack) + S→C qua `entity:update` | `{ requestId }` | "Huyết Nộ" của Huyết Tộc (`BLOOD`) |
| 6 | `chat:send` mở rộng | C→S (ack) | `channel` thêm `world`, `private` (kèm `to`), `party`, `guild` | Redis pub/sub `chat:world`, `chat:pm:{characterId}` |
| 6 | `party:invite`, `party:accept`, `party:leave`, `party:kick`, `party:state` | C→S / S→C | `{ targetName }`, `{ partyId }`, `{ members }` | tổ đội chỉ ở RAM/Redis |
| 6 | `guild:create`, `guild:invite`, `guild:join`, `guild:leave`, `guild:rank`, `guild:members`, `guild:chat` | C→S / S→C | `{ requestId, name }`… | |
| 6 | `friend:*` | C→S / S→C | `{ targetName }`, `{ friends }` | |
| 6 | `zone:switch` | C→S (ack) | `{ instanceNo }` | thành công → `map:enter` với lý do mới `zone` (thêm vào enum) |
| 7 | `trade:request`, `trade:respond`, `trade:offer`, `trade:confirm`, `trade:cancel` | C→S (ack) | `{ requestId, tradeId?, items?, gold? }` | khoá khi xác nhận; transaction Serializable |
| 7 | `trade:state`, `trade:completed` | S→C | `{ tradeId, offers, confirmed }`, `{ tradeId, received }` | diff có thẩm quyền, ghi `trade_logs` |
| 7 | `pk:mode`, `pk:challenge` | C→S (ack) | `{ mode }`, `{ targetEid }` | |
| 7 | `upgrade:preview`, `upgrade:execute`, `upgrade:result` | C→S (ack) / S→C | `{ itemId }`, `{ requestId, itemId }`, `{ success, item }` | tỉ lệ do server, trong transaction |
| 8 | `admin:broadcast` | nội bộ (Admin → server qua REST + Redis pub/sub) | `{ kind, text, ttlMs }` | client nhận qua `system:notice` |
| 8 | `admin:kick` | nội bộ | `{ accountId, reason }` | client nhận `kicked` |

---

## 13. Versioning & tương thích

**Không cần tăng `PROTOCOL_VERSION`** (thay đổi cộng thêm):
- Thêm event S→C mới: client cũ bỏ qua event không đăng ký.
- Thêm event C→S mới: server triển khai trước, client mới dùng sau.
- Thêm trường **tuỳ chọn** vào object (client phải bỏ qua trường lạ; schema S→C phía client dùng `.passthrough()` chỉ khi validate ở dev). Với payload C→S, server phải chấp nhận trường mới **trước** khi client gửi vì schema server là `.strict()`.
- Thêm phần tử vào **cuối** tuple: client đọc theo chỉ số và bỏ qua phần tử thừa.
- Thêm giá trị enum mà client cũ xử lý được bằng nhánh mặc định (ví dụ `KickReason` mới → thông báo chung, `AnimId` mới → `IDLE`).

**Bắt buộc tăng `PROTOCOL_VERSION`** (phá vỡ tương thích): đổi tên/xoá event hoặc trường; đổi thứ tự, kiểu hay đơn vị trong tuple; đổi ngữ nghĩa (ví dụ `seq` không còn reset mỗi kết nối, tick đổi tần số); biến trường tuỳ chọn thành bắt buộc; đổi luật handshake hoặc mã lỗi mà client cũ phụ thuộc; đổi `TICK_MS`, hằng số vật lý hay thuật toán `stepPlayer` (client cũ dự đoán sai).

**Quy trình:**
1. Mỗi lần tăng: cập nhật `PROTOCOL_VERSION` trong `@dw/shared`, ghi mục thay đổi ở đầu tài liệu này, cập nhật test hợp đồng (`schemas.spec.ts`) và bot tải.
2. `minClientVersion` trong `GET /api/public/status` (env `MIN_CLIENT_VERSION`) cho biết bản client tối thiểu; client so `VITE_APP_VERSION` theo semver **trước** khi đăng nhập, thấp hơn (hoặc `protocolVersion` trong cùng phản hồi khác `PROTOCOL_VERSION` của bundle, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-183) thì hiện "Đã có phiên bản mới" và tải lại (bundle có hash, `index.html` gửi `Cache-Control: no-cache`). Handshake kiểm lại lần nữa (`PROTOCOL_MISMATCH`).
3. GĐ1 triển khai bằng restart: client đang chơi nhận `kicked SERVER_SHUTDOWN`, kết nối lại; nếu protocol đã tăng thì nhận `PROTOCOL_MISMATCH` và tự tải lại đúng một lần.
4. Khi scale nhiều instance (GĐ9), một bản phát hành phải giữ được cả hai phiên bản trong thời gian cuốn chiếu, hoặc chuyển hết người chơi bằng bảo trì; quyết định ghi vào [DECISIONS.md](DECISIONS.md).

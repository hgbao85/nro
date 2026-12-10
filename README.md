# Dragon World

MMORPG 2D side-scrolling nguyên bản chạy trên trình duyệt (PC và điện thoại).
Kiến trúc client–server, server authoritative. Stack: React + Vite + Phaser 3, NestJS + Socket.IO, PostgreSQL + Prisma, Redis.

## Trạng thái

**Giai đoạn 1 đang làm: mốc M1 (nền móng), M2 (tài khoản, nhân vật), M3 (world một người) và M4 (multiplayer) đã xong.** Chạy 4 lệnh khởi động ([D-03, D-33](docs/DECISIONS.md)) rồi mở http://localhost:5173: đăng ký, đăng nhập (có ghi nhớ), quên và đặt lại mật khẩu (thư xem ở Mailpit http://localhost:8025), tạo tối đa 3 nhân vật thuộc 3 tộc, rồi vào game: chạy, đi bộ, nhảy bằng bàn phím (A/D hoặc ←/→, Space, giữ Shift để đi bộ) hoặc joystick ảo trên điện thoại xoay ngang, qua cổng sang map khác, xem HUD, mini-map, cửa sổ Thông tin nhân vật (C) và Bản đồ thế giới (M). Server ở cổng 3000. Từ mốc M4 có multiplayer: thấy người chơi khác di chuyển mượt trên cùng map, chat bản đồ (Enter), cửa sổ Cài đặt (O: âm lượng, hiện tên, chế độ điều khiển, về chọn nhân vật, đăng xuất), tự kết nối lại khi rớt mạng. Cần Node ≥ 22.12, pnpm 9.15 và Docker Desktop đang chạy. Hướng dẫn chạy đầy đủ của GĐ1 có ở mốc M5.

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

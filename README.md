# Dragon World

MMORPG 2D side-scrolling nguyên bản chạy trên trình duyệt (PC và điện thoại).
Kiến trúc client–server, server authoritative. Stack: React + Vite + Phaser 3, NestJS + Socket.IO, PostgreSQL + Prisma, Redis.

## Trạng thái

**Giai đoạn 1 đang làm: mốc M1 (nền móng) và M2 (tài khoản, nhân vật) đã xong.** Chạy 4 lệnh khởi động ([D-03, D-33](docs/DECISIONS.md)) rồi mở http://localhost:5173: đăng ký, đăng nhập (có ghi nhớ), quên và đặt lại mật khẩu (thư xem ở Mailpit http://localhost:8025), tạo tối đa 3 nhân vật thuộc 3 tộc, xoá nhân vật. Server ở cổng 3000. Vào game và di chuyển có từ mốc M3. Cần Node ≥ 22.12, pnpm 9.15 và Docker Desktop đang chạy. Hướng dẫn chạy đầy đủ của GĐ1 có ở mốc M5.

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

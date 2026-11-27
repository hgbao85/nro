# Dragon World

MMORPG 2D side-scrolling nguyên bản chạy trên trình duyệt (PC và điện thoại).
Kiến trúc client–server, server authoritative. Stack: React + Vite + Phaser 3, NestJS + Socket.IO, PostgreSQL + Prisma, Redis.

## Trạng thái

**Giai đoạn 1 đang làm: mốc M1 (nền móng) đã xong.** Đã chạy được 4 lệnh khởi động ([D-03, D-33](docs/DECISIONS.md)); server có `GET /health` (cổng 3000), client mới có màn khung (cổng 5173). Cần Node ≥ 22.12, pnpm 9.15 và Docker Desktop đang chạy. Hướng dẫn chạy đầy đủ của GĐ1 có ở mốc M5.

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

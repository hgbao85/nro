# Dragon World

MMORPG 2D side-scrolling nguyên bản chạy trên trình duyệt (PC và điện thoại).
Kiến trúc client–server, server authoritative. Stack: React + Vite + Phaser 3, NestJS + Socket.IO, PostgreSQL + Prisma, Redis.

## Trạng thái

**Giai đoạn 0 (tài liệu) đã hoàn tất và sửa theo báo cáo QA GĐ0; trưởng dự án đã cho bắt đầu Giai đoạn 1 ngay sau commit sửa lỗi này.** Commit này chưa có mã nguồn. Hướng dẫn chạy sẽ có ở Giai đoạn 1 theo quy trình 4 lệnh ([D-03, D-33](docs/DECISIONS.md)):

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

# Bộ sinh map

`dawn_village.tmj` và `windy_meadow.tmj` ở thư mục cha được **sinh tất định** từ mã trong thư mục này. Thiết kế của từng map nằm trong code, nên file `.tmj` sinh lại lúc nào cũng ra đúng một kết quả, giống từng byte.

| File | Nội dung |
|---|---|
| `dawn-village.ts`, `windy-meadow.ts` | Thiết kế map: mặt đất từng cột, platform một chiều, decor, spawn, portal, zone, map properties |
| `map-design.ts` | Kiểu `MapDesign` và hàm hỗ trợ (đoạn mặt đất, hash tất định để rải decor) |
| `terrain.ts` | Vẽ 4 tile layer: `collision` (0/1/2) và `background_decor`, `ground`, `foreground_decor` (gid của `tiles_{theme}`, bảng `ThemeTile` ở `src/map/tileset-layout.ts`) |
| `decor-scatter.ts` | Rải ô cỏ, hoa, sỏi, bụi, hàng rào trên mặt đất |
| `tmj-writer.ts` | Ghép Tiled JSON 1.10 (orthogonal, ô 32, 2 tileset nhúng theo A-22) và tuần tự hoá: khoá theo thứ tự chữ cái, mỗi hàng ô của `data` một dòng |
| `reachability.ts` | Mô hình kiểm map chơi được (đi bộ, nhảy tối đa 3 ô), dùng trong test |
| `index.ts` | `generateMapFiles()` |

## Sinh lại sau khi sửa thiết kế

```powershell
pnpm --filter @dw/shared exec vitest run src/map/generated-maps.spec.ts -u
```

Test `src/map/generated-maps.spec.ts` so file đã commit với output của bộ sinh (`toMatchFileSnapshot`). Có cờ `-u` thì test ghi đè file. Không có cờ thì test chỉ so và báo lỗi khi file lệch, nên trong CI mọi chỉnh tay vào `.tmj` mà không sửa bộ sinh đều bị bắt.

Sau khi sinh lại, chạy `pnpm --filter @dw/shared test:unit`. Test `src/map/content-maps.spec.ts` validate 2 map và kiểm từ spawn `default` tới được mọi spawn, mọi portal, mọi chỗ đứng, và từ mọi chỗ đứng quay về được spawn `default`.

## Quy tắc khi sửa

- Sửa hình học, spawn, portal hoặc zone thì tăng thuộc tính `version` của map, vì client so `version` với `mapVersion` của `map:enter`.
- Mỗi bậc đất hoặc tầng platform cao tối đa 3 ô (96 px) so với chỗ đứng bên dưới, vì đỉnh nhảy là 106,75 px.
- Decor chỉ dùng `kind` có texture trong manifest của map ([ASSETS.md](../../../../../docs/ASSETS.md) mục 4.12).
- Bảng `ThemeTile` chỉ được thêm ô vào cuối ([ASSETS.md](../../../../../docs/ASSETS.md) mục 4.8).
- Mở file `.tmj` bằng Tiled để xem thì được. Nếu muốn sửa, sửa bộ sinh rồi sinh lại, không lưu đè từ Tiled. Ảnh tileset `tilesets/*.png` do công cụ xuất từ bộ sinh procedural tạo ra; khi chưa có ảnh, Tiled vẫn mở được map nhưng ô hiện trống.

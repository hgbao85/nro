# DRAGON WORLD — Nguồn gốc, giấy phép asset và hướng dẫn mỹ thuật

| Thuộc tính | Giá trị |
|---|---|
| Phiên bản | 1.1 (hướng mỹ thuật nhân vật anime võ thuật theo D-48: mục 4.2, 4.3, 4.6, 4.7). Bản 1.0: bản đầu |
| Ngày | 2026-12-05 |
| Căn cứ | [MASTER_SPEC.md](MASTER_SPEC.md) mục "Điều chỉnh so với bản yêu cầu gốc", điểm 6 (chính sách asset); D-07, D-22, D-23, D-25, D-40, D-41, D-45, D-47, D-48 trong [DECISIONS.md](DECISIONS.md) |
| Người soạn | Đội dev (session Code) |
| Liên quan | [LEGAL.md](LEGAL.md) · [ASSUMPTIONS.md](ASSUMPTIONS.md) · [MASTER_SPEC.md](MASTER_SPEC.md) · [ARCHITECTURE.md](ARCHITECTURE.md) |

> **Đây là nơi DUY NHẤT ghi nguồn gốc và giấy phép của asset** (D-25). Tài liệu khác chỉ liên kết tới file này, không chép lại bảng đăng ký. Quy tắc bản quyền chung (tác phẩm khác, từ cấm, thiết kế phải tránh) nằm ở [LEGAL.md](LEGAL.md) (D-22).

"Asset" trong file này gồm: ảnh, sprite, tileset, nền, icon, font, âm thanh, nhạc, dữ liệu bản đồ Tiled và mọi tệp nội dung đi kèm bản build cho người chơi. Công cụ (Tiled, trình vẽ pixel art, trình chỉnh ảnh) không phải asset và không cần đăng ký, **trừ khi** dùng nội dung mẫu đi kèm công cụ đó.

---

## 1. Chính sách asset

### 1.1 Nguồn được phép

| Nguồn | Điều kiện | Ghi chú |
|---|---|---|
| Tự tạo — sinh bằng code (procedural) | Code sinh nằm trong repo; không lấy dữ liệu pixel từ ảnh bên ngoài | Toàn bộ hình ảnh GĐ1 thuộc nhóm này |
| Tự tạo — thành viên đội vẽ, thu âm | Người làm là thành viên dự án hoặc cộng tác viên có thoả thuận chuyển giao quyền bằng văn bản | Ghi tên người làm ở cột "Tác giả" |
| CC0 1.0 | Có trang nguồn ghi rõ CC0 | Không bắt buộc ghi công nhưng vẫn ghi nguồn ở bảng đăng ký |
| CC-BY 3.0 / 4.0 | Ghi công đúng định dạng ở mục 1.4 | Ghi rõ phiên bản giấy phép |
| SIL Open Font License 1.1 (font) | Kèm tệp `OFL.txt` cạnh tệp font; xem mục 1.4 | Áp dụng cho font UI |
| MIT, ISC, Apache-2.0 (icon SVG, shader, dữ liệu dạng code) | Giữ nguyên thông báo bản quyền và văn bản giấy phép | Ví dụ bộ icon SVG mã nguồn mở |

### 1.2 Phải được trưởng dự án duyệt từng trường hợp

- CC-BY-SA (buộc tác phẩm phái sinh dùng cùng giấy phép).
- Asset mua có giấy phép thương mại: phải lưu văn bản giấy phép và xác nhận giấy phép cho phép **phân phối trong game web** (người chơi tải được tệp asset về trình duyệt).
- Asset có dùng công cụ AI hỗ trợ: phải ghi tên công cụ, phiên bản mô hình, điều khoản sử dụng của công cụ và mô tả yêu cầu (prompt). GĐ1 không dùng loại này.

### 1.3 Bị cấm

- Asset trích xuất, "rip" hoặc lấy từ game khác (kể cả từ các trang tổng hợp sprite), và mọi bản vẽ lại, đồ lại hay chỉnh sửa từ chúng.
- Fan art của thương hiệu khác; asset mô phỏng nhân vật, trang phục, biểu tượng, logo của tài sản trí tuệ của bên thứ ba.
- Ảnh do AI tạo bắt chước nhân vật được bảo hộ hoặc phong cách của một thương hiệu, tác phẩm hay hoạ sĩ cụ thể (ví dụ prompt có tên tác phẩm, nhân vật hoặc hoạ sĩ).
- Giấy phép NC (phi thương mại), ND (không phái sinh), "chỉ dùng cá nhân", "miễn phí" nhưng không có văn bản giấy phép, hoặc không rõ giấy phép.
- Font hệ thống của Windows/macOS/Android/iOS **nhúng vào bản build** (giấy phép không cho phân phối lại). Được phép gọi tên font hệ thống trong CSS vì không đóng gói tệp.
- Âm thanh, nhạc lấy từ game, phim, bài hát thương mại.
- Asset có watermark, logo thương hiệu, hoặc metadata (EXIF, PNG text chunk) chứa tên của bên thứ ba.

### 1.4 Ghi công và font

- **CC-BY:** dòng ghi công theo mẫu `«Tên tác phẩm» — Tác giả — Nguồn (link) — Giấy phép (link) — Đã chỉnh sửa: <mô tả>` (bỏ phần cuối nếu không sửa). Trước khi thêm asset CC-BY đầu tiên phải có màn "Ghi công" trong game hiển thị nội dung thật; nội dung màn này sinh tự động từ bảng đăng ký ở mục 3 lúc build, không chép tay sang nơi khác (D-25).
- **OFL 1.1:** đặt `OFL.txt` cùng thư mục với tệp font; không bán tệp font riêng lẻ. Nếu font có "Reserved Font Name", kiểm tra văn bản OFL và FAQ của OFL trước khi subset hay chỉnh sửa, vì bản đã chỉnh sửa có thể không được giữ tên gốc.

---

## 2. Quy trình thêm asset

### 2.1 Checklist (bắt buộc cho mọi asset, kể cả asset tự tạo)

- [ ] Nguồn thuộc nhóm được phép ở mục 1.1 (hoặc đã được trưởng dự án duyệt theo mục 1.2).
- [ ] **URL nguồn**: trang gốc của tác giả hoặc trang tải chính thức, không phải trang đăng lại. Asset tự tạo ghi "—".
- [ ] **Tác giả**: tên hoặc bí danh, kèm link hồ sơ nếu có.
- [ ] **Giấy phép** kèm phiên bản chính xác (ví dụ "CC-BY 4.0", "OFL 1.1").
- [ ] **Bằng chứng** lưu theo mục 2.2.
- [ ] **Ngày thêm** theo định dạng `YYYY-MM-DD`.
- [ ] **Người thêm** (ghi ở cột "Ghi chú").
- [ ] **Tệp bị ảnh hưởng**: đường dẫn trong repo và texture key liên quan (cột "Tệp/thư mục", "Ghi chú").
- [ ] Texture key và tên tệp đúng quy ước mục 4.5.
- [ ] Không chứa từ cấm theo [LEGAL.md](LEGAL.md) (tên tệp, tên layer, metadata); đã xoá metadata EXIF/PNG text.
- [ ] CC-BY: dòng ghi công theo mục 1.4. Font: có `OFL.txt` và đã thử hiển thị chuỗi tiếng Việt ở mục 4.11.
- [ ] Thêm dòng vào bảng đăng ký mục 3 **trong cùng commit** với asset; commit theo Conventional Commits, ví dụ `chore(assets): add AS-008 ui font`.
- [ ] Trưởng dự án hoặc QA xem bằng mắt asset hình ảnh (TC-P1-IP-03 của QA).

### 2.2 Bằng chứng giấy phép

| Loại nguồn | Bằng chứng cần lưu | Nơi lưu |
|---|---|---|
| Tự tạo bằng code | Tệp code sinh asset (lịch sử git là bằng chứng) | Chính tệp trong repo |
| Tự tạo bằng tay | Tệp nguồn (ví dụ tệp vẽ gốc) hoặc xác nhận chuyển giao quyền của cộng tác viên | `docs/asset-proofs/<ID>/` |
| CC0, CC-BY, OFL, MIT... | Bản sao nguyên văn giấy phép (`LICENSE.txt`) và bản lưu trang nguồn có ngày (PDF hoặc ảnh chụp, hoặc link bản lưu trữ web ghi ở cột "Ghi chú") | `docs/asset-proofs/<ID>/` |
| Asset mua | Hoá đơn (đã che thông tin thanh toán) và văn bản giấy phép thương mại | `docs/asset-proofs/<ID>/` |

### 2.3 Sửa hoặc gỡ asset

- Không xoá dòng khỏi bảng đăng ký. Asset bị gỡ thì giữ dòng, ghi "Đã gỡ YYYY-MM-DD — lý do" ở cột "Ghi chú".
- Thay asset bằng phiên bản khác cùng nguồn: cập nhật cột "Ngày thêm" và ghi phiên bản cũ ở "Ghi chú". Khác nguồn thì tạo ID mới.
- ID có dạng `AS-001`, tăng dần, không dùng lại.

---

## 3. Bảng đăng ký asset

"chờ GĐ1" ở cột "Ngày thêm" nghĩa là asset đã được lên kế hoạch nhưng tệp chưa tồn tại (GĐ0 chưa có code); điền ngày thật khi commit tệp.

| ID | Tệp/thư mục | Loại | Nguồn | Tác giả | Giấy phép | Link | Ngày thêm | Ghi chú |
|---|---|---|---|---|---|---|---|---|
| AS-001 | `apps/client/src/game/assets/procedural/` (bộ sinh nhân vật) | Sprite sheet nhân vật, sinh lúc chạy | Tự tạo, sinh bằng code | Đội dev Dragon World | Thuộc dự án ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-26) | — | 2026-11-27 | Key `char_{race}_body_g{g}`, `char_{race}_hair_{n}_back_g{g}`, `char_{race}_hair_{n}_front_g{g}`, `char_{race}_h{n}_c{n}_o{n}_g{g}`; 2 dáng theo giới tính, sinh lười khi cần (D-40). GĐ1 chỉ sinh 5 trạng thái `idle`…`fall`. Theo mục 4.2–4.7. Vẽ lại theo hướng anime võ thuật D-48 (2026-12-05): tỉ lệ chibi, mắt anime, viền chọn lọc, võ phục, tóc anime; cùng key, cùng bố cục sheet. |
| AS-002 | `apps/client/src/game/assets/procedural/` (bộ sinh tileset); bản PNG xuất để chỉnh trong Tiled ở `packages/shared/content/maps/tilesets/` | Tileset ô 32×32 (art 16 px ×2) | Tự tạo, sinh bằng code | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-11-27 | `tiles_village`, `tiles_meadow`, `tiles_collision`. PNG xuất là bản sao của cùng asset, client GĐ1 không tải. Theo mục 4.8. Bộ sinh đã có (2026-11-27); công cụ xuất PNG trong `tools/` chưa làm ở M2, nên `packages/shared/content/maps/tilesets/*.png` chưa tồn tại (client không tải). |
| AS-003 | `apps/client/src/game/assets/procedural/` (bộ sinh parallax) | Nền parallax 2 lớp | Tự tạo, sinh bằng code | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-11-27 | `bg_village_far`, `bg_village_near`, `bg_meadow_far`, `bg_meadow_near`. Cặp `bg_village_*` cũng là hình nền màn đăng nhập (theo `bgTheme` của `dawn_village`, [MASTER_SPEC.md](MASTER_SPEC.md) Phần 3). Theo mục 4.9. Màn đăng nhập dùng `renderParallax('village', 'far')` và `renderParallax('village', 'near')` của cùng bộ sinh (`features/auth/backdrop-render.ts`, chạy trong Web Worker `features/auth/backdrop-layers.worker.ts`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-188); `features/auth/world-backdrop.tsx` hiện kết quả, lặp ngang, lớp gần neo đáy. |
| AS-004 | `apps/client/src/game/assets/procedural/` (bộ sinh decor và hiệu ứng) | Sprite decor, hiệu ứng cổng | Tự tạo, sinh bằng code | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-11-27 | `decor_tree`, `decor_house`, `decor_sign`, `decor_rock`, `fx_portal`. Theo mục 4.10. |
| AS-005 | `packages/shared/content/maps/dawn_village.tmj`, `packages/shared/content/maps/windy_meadow.tmj` | Dữ liệu bản đồ Tiled JSON | Tự tạo, sinh bằng code (`packages/shared/content/maps/tools/`, hướng dẫn ở `README.md` cùng thư mục) | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-11-27 | Chỉ dùng tileset AS-002; không dùng tileset mẫu của Tiled. File `.tmj` là đầu ra của bộ sinh: không sửa tay bằng Tiled (`src/map/generated-maps.spec.ts` báo lỗi khi `.tmj` lệch bộ sinh). |
| AS-006 | Tệp CSS trong `apps/client/src/app/`, `apps/client/src/ui/`, `apps/client/src/features/` và `apps/client/src/input/touch-controls/` (`touch-controls.css`: joystick ảo, nút nhảy); icon SVG viết trực tiếp trong component React (kể cả `input/touch-controls/jump-button.tsx`, `features/hud/fullscreen-button.tsx`, `features/hud/touch-menu.tsx`, `app/rotate-device-overlay.tsx`; đường nối của `features/world-map/world-map-window.tsx`) | Giao diện CSS, icon SVG | Tự tạo, viết tay | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-11-27 | HUD (thanh HP/KI/EXP), khung chat, joystick ảo, nút nhảy, lớp phủ. Không dùng ảnh bitmap. Hình nền màn đăng nhập là parallax AS-003, không thuộc dòng này. Theo mục 4.11. Màn đăng nhập/đăng ký/bảo trì có nền trời CSS theo dải (bảng màu mục 4.9): hiện trong lúc worker sinh parallax AS-003, và giữ nguyên khi không có Worker, không vẽ được canvas hoặc sinh lỗi ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-188); nền chính là parallax AS-003. |
| AS-007 | `apps/client/public/favicon.svg`; biểu tượng logo dạng SVG | Favicon, logo chữ "Dragon World" | Tự tạo, SVG viết tay | Đội dev Dragon World | Thuộc dự án (A-26) | — | chờ GĐ1 | Chữ logo dựng bằng font có giấy phép mở AS-008 ([MASTER_SPEC.md](MASTER_SPEC.md) Phần 3). Cần trưởng dự án duyệt ([ASSUMPTIONS.md](ASSUMPTIONS.md) Q-04). |
| AS-008 | `apps/client/public/fonts/` (dự kiến), kèm `OFL.txt` | Font UI | Be Vietnam Pro (dự kiến) | Ghi theo trang nguồn khi xác minh | SIL Open Font License 1.1 (cần xác minh) | https://fonts.google.com/specimen/Be+Vietnam+Pro | chưa thêm | **Dự kiến — cần xác minh hỗ trợ tiếng Việt và giấy phép OFL trước khi thêm.** Tự host `woff2` các độ đậm 400, 600, 700; không tải từ CDN bên ngoài. Khi chưa thêm, UI dùng font hệ thống (không đóng gói nên không cần đăng ký). |
| AS-009 | `apps/client/src/game/assets/procedural/audio/` (`bgm-village.ts`, `bgm-meadow.ts`, `theme-composer.ts`, `synth.ts`, `audio-job.ts`, `audio-keys.ts`, `generated-audio.ts`, `index.ts`; phát bằng `apps/client/src/game/audio/`) | Nhạc nền vòng lặp theo map | Tự tạo, sinh bằng code | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-12-04 | Key `bgm_village`, `bgm_meadow` (= thuộc tính map `music`). Giai điệu tự sáng tác. Âm lượng theo thanh nhạc trong Cài đặt (D-45). Theo đoạn "Âm thanh GĐ1" dưới bảng. Mono 22 050 Hz, sinh tất định bằng PRNG có seed: `bgm_village` 12 ô nhịp 4/4 ở 96 BPM = 30 s, `bgm_meadow` 16 ô nhịp 3/4 ở 132 BPM ≈ 21,8 s; vòng lặp đủ ô nhịp, hai đầu về 0. |
| AS-010 | `apps/client/src/game/assets/procedural/audio/sfx.ts` (cùng `synth.ts`, `audio-job.ts`, `audio-keys.ts`, `index.ts`) | Tiếng hiệu ứng | Tự tạo, sinh bằng code | Đội dev Dragon World | Thuộc dự án (A-26) | — | 2026-12-04 | Key `sfx_jump`, `sfx_ui_click`. Âm lượng theo thanh hiệu ứng trong Cài đặt (D-45). Theo đoạn "Âm thanh GĐ1" dưới bảng. `sfx_jump` 0,18 s, `sfx_ui_click` 0,05 s. |

**Âm thanh GĐ1:** nhạc nền vòng lặp mỗi map (thuộc tính map `music` = `bgm_village` cho `dawn_village`, `bgm_meadow` cho `windy_meadow`) và tiếng hiệu ứng `sfx_jump` (nhân vật của mình bắt đầu nhảy), `sfx_ui_click` (bấm nút giao diện), sinh bằng code (Web Audio API, `apps/client/src/game/assets/procedural/audio/`); Cài đặt có hai thanh âm lượng riêng, đều điều khiển gain thật: thanh nhạc cho nhạc nền (AS-009), thanh hiệu ứng cho tiếng hiệu ứng (AS-010); giá trị lưu `localStorage` ([MASTER_SPEC.md](MASTER_SPEC.md) Phần 17, D-07, D-45).

- Bộ sinh tạo `AudioBuffer` lúc chạy và đăng ký đúng key mà tệp âm thanh thật sẽ dùng sau này, nên thay âm thanh không phải đổi code (giống texture, mục 4).
- Nhạc nền mono, vòng lặp 16–32 giây, nối vòng không có tiếng "bụp"; mỗi tiếng hiệu ứng ≤ 0,5 giây. Rời map thì giải phóng buffer nhạc nền của map cũ (mục 4.12).
- Trình duyệt chỉ cho phát âm thanh sau thao tác đầu tiên của người chơi, nên nhạc nền bắt đầu sau lần bấm phím, bấm chuột hoặc chạm đầu tiên (D-45).
- Giai điệu và tiếng hiệu ứng tự sáng tác, không phỏng theo nhạc hay hiệu ứng âm thanh của game/thương hiệu khác ([LEGAL.md](LEGAL.md)).
- Thay bằng âm thanh từ gói CC0 thì tạo ID mới (mục 2.3). Mọi âm thanh phải được đăng ký ở bảng trên trước khi merge (D-25).

---

## 4. Hướng dẫn mỹ thuật (art direction)

Toàn bộ mục này là chuẩn cho cả placeholder procedural (GĐ1) và art thật về sau. Placeholder đăng ký **đúng texture key** mà atlas thật sẽ dùng, nên thay art không phải đổi code.

### 4.1 Lưới pixel và tỉ lệ

| Quy tắc | Giá trị |
|---|---|
| Mật độ | 1 pixel art = 2 px thế giới (hằng client `ART_SCALE = 2`) |
| Tile | Vẽ 16×16 pixel art, hiển thị 32×32 px thế giới = `TILE_SIZE` |
| Lọc ảnh | Phaser `pixelArt: true` (nearest), `roundPixels`; không mipmap |
| Camera | zoom = clamp(chiều cao viewport CSS / 640, 1, 3) × DPR ([ARCHITECTURE.md](ARCHITECTURE.md) mục 6.4, 18) |
| Texture tileset | Đã phóng sẵn ×2 (ô 32×32 trong texture) vì ô của map Tiled là 32×32 |
| Texture sprite, nền | Giữ độ phân giải 1×, hiển thị bằng `setScale(ART_SCALE)` hoặc `tileScale = ART_SCALE` (tiết kiệm bộ nhớ GPU 4 lần) |

Quy trình art thật (sau GĐ1): vẽ ở 1× → tileset xuất PNG đã phóng ×2 bằng nearest-neighbour; sprite và nền xuất ở 1× → đóng atlas → đặt ở `apps/client/public/atlas/`. Nơi lưu tệp vẽ gốc chốt khi có hoạ sĩ.

### 4.2 Khung nhân vật

| Quy tắc | Giá trị |
|---|---|
| Kích thước frame | **32×32 pixel art** (hiển thị 64×64 px thế giới), mọi trạng thái dùng cùng kích thước |
| Gốc (origin) | `(0.5, 1)`: điểm giữa cạnh dưới frame trùng gốc toạ độ vật lý (x tâm, y chân) |
| Đường chân | Chân chạm hàng pixel cuối (y = 31) ở mọi frame đứng trên mặt đất |
| Thân | Từ gót tới đỉnh đầu (không tính tóc, sừng) cao 22 pixel art = 44 px thế giới, rộng khoảng 10 pixel art = 20 px thế giới, khớp hitbox 20×44 |
| Tỉ lệ (chibi, D-48) | Đầu cao 10 pixel art (hàng 10..19), rộng 10 ở dáng nam, 11 ở dáng nữ; tính cả mũ tóc 1 hàng thì đầu : thân ≈ 1 : 2 (đầu da 10/22 ≈ 1 : 2,2). Thân áo 6 hàng (vai hàng 20, đai hàng 24, vạt/hông hàng 25), chân 6 hàng (26..31) ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-276) |
| Mặt (D-48) | Nhìn 3/4 sang phải. Mắt anime 2×3 pixel art: hàng mi tối + mống mắt 2×2 có đúng 1 pixel sáng; mày đậm xếch chữ V: đuôi ngoài cách mi 1 hàng, đầu trong (phía sống mũi) hạ sát hàng mi tạo nét quyết tâm; miệng mím 1–2 pixel; bóng tóc mái đổ trên trán; 1 pixel sáng ở gò má phía trước, dưới đuôi mắt xa. Dáng nữ thêm lông mi hất ở đuôi mắt (A-277) |
| Kỹ thuật vẽ (D-48) | Viền chọn lọc 1 pixel quanh bóng đen, tối hơn vật liệu bên trong (viền < sắc độ tối < gốc ở mọi vật liệu), không đen tuyền cạnh vùng sáng (mục 4.6); cel-shading 2 tông (gốc + tối) và 1 điểm sáng nhỏ (vai, má, đốt tay, ánh tóc); bảng màu bão hoà, tươi (mục 4.7) |
| Phần vượt hitbox | Tóc, sừng, vạt áo được vượt hitbox nhưng phải nằm trong frame: tóc nhô tối đa 4 hàng trên đỉnh đầu (D-48), sừng Huyết Tộc tối đa 3 hàng (A-174); không chi tiết nào chạm mép frame |
| Khoảng trống ngang | Khoảng 11 pixel art mỗi bên thân, dành cho tư thế đánh và kỹ năng (GĐ2+) |
| Hướng | Vẽ quay phải; quay trái bằng `flipX` khi cờ `FACING_LEFT` bật. Thiết kế phải đọc đúng khi lật (không có chữ hay ký hiệu chỉ ở một bên) |
| Nhận diện | Mỗi tộc phải nhận ra được chỉ bằng bóng đen (silhouette) ở 1×, ở cả hai dáng |
| Giới tính (D-40) | Mỗi tộc có 2 dáng: nam (`MALE`, `g` = 0) và nữ (`FEMALE`, `g` = 1). Dáng nữ vai hẹp hơn dáng nam cùng tộc, đầu rộng hơn 1 pixel (mặt tròn, mắt xa nhau hơn), tóc dài hơn. Hai dáng dùng chung kích thước frame, gốc, đường chân, chiều cao thân 22 pixel art, hitbox 20×44 và bảng animation mục 4.3; giới tính chỉ là ngoại hình, không đổi chỉ số hay vật lý |

### 4.3 Animation theo trạng thái

Thứ tự hàng trong sprite sheet trùng `AnimId` (dùng chung với `deriveAnim(state)` ở `@dw/shared`).

| AnimId | Trạng thái (tên frame) | Số frame | FPS | Phát | Dùng từ |
|---|---|---|---|---|---|
| 0 | `idle` | 4 | 6 | Lặp | GĐ1 |
| 1 | `walk` | 6 | 10 | Lặp | GĐ1 |
| 2 | `run` | 6 | 14 | Lặp | GĐ1 |
| 3 | `jump` | 2 | 10 | Một lần, giữ frame cuối | GĐ1 |
| 4 | `fall` | 2 | 8 | Lặp | GĐ1 |
| 5 | `attack` | 4 | 16 | Một lần | GĐ2+ |
| 6 | `skill` | 4 | 12 | Một lần | GĐ2+ |
| 7 | `hurt` | 2 | 10 | Một lần | GĐ2+ |
| 8 | `die` | 4 | 8 | Một lần, giữ frame cuối | GĐ2+ |
| 9 | `revive` | 4 | 8 | Một lần | GĐ2+ |

- Tư thế theo D-48 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-279): `idle` là thế thủ võ thuật, hai nắm đấm trước ngực (tay xa ngang cằm, tay gần trước ngực), chân trước bước lên, chân sau lùi, nhún 1 pixel art 2 nhịp (frame 0–1 cao, 2–3 thấp). `walk`: bước thủ, tay đánh nhẹ. `run`: đổ người về trước 3 pixel art, tay vung mạnh. Cả `walk`/`run` là chu kỳ hai bước, frame 0 và 3 là lúc chạm đất. `jump`: frame 0 bật lên, tay trước vươn chéo lên trước mặt (nắm đấm ngang trán, ra ngoài đầu), tay sau vung ra sau; frame 1 co gối: gối trước nâng ngang đai, nhô ra trước thân, cẳng chân gập về dưới hông, hai bàn chân nhấc 3 hàng. `fall`: hai tay dang ngang, tóc/vạt áo bay ngược lên.
- Bụi đất khi tiếp đất (D-48) cần lớp hiệu ứng `fx_*` riêng cho nhân vật; GĐ1 chưa có lớp này (chỉ có `fx_portal` của map) nên đưa vào backlog GĐ2 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-280).
- Tóc dài, dải khăn, vạt đai và vạt áo trễ nhịp 1 frame so với thân (rõ nhất ở Linh Tộc).
- Thời lượng `attack`/`skill` có thể chỉnh FPS ở GĐ2 cho khớp thời gian hồi chiêu và frame trúng đòn; số frame giữ nguyên.
- GĐ1 procedural chỉ cần sinh 5 hàng đầu; các hàng còn lại thêm khi tính năng có logic (GĐ2).

### 4.4 Bố cục sprite sheet và phối màu lúc chạy

**Bố cục:** mỗi hàng là một trạng thái theo `AnimId` (hàng 0 = `idle` … hàng 9 = `revive`), cột là chỉ số frame (tối đa 6 cột), khoảng cách 2 px trong suốt giữa các frame (chống lem viền). Sheet đầy đủ khoảng 202×338 px (RGBA ≈ 273 KB); GĐ1 chỉ 5 hàng, khoảng 202×168 px (≈ 136 KB).

**Lớp ghép** (cùng bố cục frame, vẽ bằng màu khoá):

1. `char_{race}_hair_{n}_back_g{g}` — phần tóc phía sau thân (tóc dài, đuôi tóc).
2. `char_{race}_body_g{g}` — thân, mặt, trang phục và các chi tiết cố định của tộc.
3. `char_{race}_hair_{n}_front_g{g}` — phần tóc phía trước (mái, tóc mai, trang sức trên tóc).

`g` là giới tính (0 = `MALE`, 1 = `FEMALE`, D-40). Lớp thân và lớp tóc đều vẽ riêng cho từng dáng vì vai, đầu và tóc khác tỉ lệ (mục 4.2); cả 4 kiểu tóc có ở cả hai dáng.

**Phối màu:** khi một nhân vật cần hiển thị, client ghép 3 lớp theo thứ tự ở trên, sau đó thay **đúng từng màu khoá** (so khớp RGB chính xác, giữ alpha) bằng màu trong bảng màu của tộc ở `packages/shared/src/race/races.ts`, tạo texture `char_{race}_h{hairStyle}_c{hairColor}_o{outfitColor}_g{g}`. Lớp được giữ trong bộ nhớ JS theo key lớp (`CharacterSheetFactory`, `apps/client/src/game/assets/procedural/character/character-factory.ts`), không đăng ký vào TextureManager; viền chọn lọc (mục 4.6) thêm từng frame sau khi ghép 3 lớp, trước khi phối màu (màu viền tính từ bảng màu của ngoại hình, không phải màu khoá). Texture nhân vật được **sinh lười** (D-40): không sinh trước mọi tổ hợp lúc khởi động; lớp của một bộ (tộc, giới tính, kiểu tóc) sinh lần đầu có texture phối màu cần tới rồi giữ theo key; texture phối màu sinh khi có entity trong AOI hoặc preview ở màn tạo nhân vật cần. Texture phối màu được giữ khi còn entity dùng và giải phóng sau 30 giây không còn entity nào dùng (tránh tạo lại liên tục khi entity ra vào biên AOI).

| Vùng | Màu khoá sáng | Màu khoá gốc | Màu khoá tối |
|---|---|---|---|
| Da | `#ff66ff` | `#ff00ff` | `#b300b3` |
| Tóc | `#66ff66` | `#00ff00` | `#00b300` |
| Trang phục chính | `#66ffff` | `#00ffff` | `#00b3b3` |
| Viền, đai | `#ffff66` | `#ffff00` | `#b3b300` |

Màu khoá không được dùng cho bất kỳ chi tiết nào khác. Texture cuối còn sót màu khoá là lỗi (test có thể quét pixel).

```ts
// apps/client/src/game/assets/texture-keys.ts
// Kiểu Race/Appearance lấy từ packages/shared/src/protocol/payloads.ts (PROTOCOL.md mục 4); bảng màu theo packages/shared/src/race/races.ts.
export const ART_SCALE = 2;

export const ANIM_STATES = [
  'idle', 'walk', 'run', 'jump', 'fall', // GĐ1 (AnimId 0..4)
  'attack', 'skill', 'hurt', 'die', 'revive', // GĐ2+ (AnimId 5..9)
] as const; // chỉ số trong mảng = AnimId
export type AnimStateName = (typeof ANIM_STATES)[number];

// GENDER_INDEX lấy từ @dw/shared (packages/shared/src/race/appearance-options.ts), hậu tố _g{0|1} (D-40)

export function charTextureKey(
  race: string,
  a: { gender: 'MALE' | 'FEMALE'; hairStyle: number; hairColor: number; outfitColor: number },
): string {
  return `char_${race.toLowerCase()}_h${a.hairStyle}_c${a.hairColor}_o${a.outfitColor}_g${GENDER_INDEX[a.gender]}`;
}

export function charLayerKeys(
  race: string, gender: 'MALE' | 'FEMALE', hairStyle: number,
): { hairBack: string; body: string; hairFront: string } { // thứ tự ghép theo mục 4.4
  const r = race.toLowerCase();
  const g = GENDER_INDEX[gender];
  return {
    hairBack: `char_${r}_hair_${hairStyle}_back_g${g}`,
    body: `char_${r}_body_g${g}`,
    hairFront: `char_${r}_hair_${hairStyle}_front_g${g}`,
  };
}

export function charAnimKey(textureKey: string, state: AnimStateName): string {
  return `${textureKey}_${state}`; // ví dụ char_blood_h1_c3_o0_g1_run
}
```

Hàm chính là `characterTextureKey(race: Race, appearance: Appearance)`; `charTextureKey` là tên gọi khác của cùng hàm.

### 4.5 Đặt tên texture key và atlas

Quy tắc chung: chữ thường, ASCII, `snake_case`, không dấu, không chứa tên thương hiệu hay từ cấm ([LEGAL.md](LEGAL.md)), không dùng chữ viết tắt trùng tên thư mục repo (D-23). `{race}` là id tộc viết thường: `human`, `spirit`, `blood`. `{g}` là giới tính: `0` = `MALE` (nam), `1` = `FEMALE` (nữ) (D-40). `{theme}` là chủ đề map: `village` (`dawn_village`), `meadow` (`windy_meadow`), trùng thuộc tính map `bgTheme`.

| Loại | Mẫu key | Ví dụ | Ghi chú |
|---|---|---|---|
| Lớp thân nhân vật | `char_{race}_body_g{g}` | `char_spirit_body_g1` | Vẽ bằng màu khoá; 3 tộc × 2 dáng = 6 lớp |
| Lớp tóc | `char_{race}_hair_{n}_back_g{g}`, `char_{race}_hair_{n}_front_g{g}` | `char_human_hair_2_front_g0` | `n` = `hairStyle` 0..3, cả 4 kiểu cho cả hai dáng; 3 × 2 × 4 × 2 = 48 lớp |
| Texture nhân vật đã phối màu | `char_{race}_h{hairStyle}_c{hairColor}_o{outfitColor}_g{g}` | `char_blood_h1_c3_o0_g1` | Sinh lười lúc chạy khi cần (D-40), tối đa 3×2×4×4×3 = 288 tổ hợp |
| Frame trong sheet | `{state}_{i}` | `run_0` … `run_5` | `state` theo mục 4.3, `i` từ 0 |
| Animation Phaser | `{textureKey}_{state}` | `char_blood_h1_c3_o0_g1_run` | |
| Tileset | `tiles_{theme}` | `tiles_village` | Trùng tên tileset trong `.tmj` |
| Tileset collision | `tiles_collision` | `tiles_collision` | Chỉ dùng trong Tiled và lớp debug ở dev |
| Nền parallax | `bg_{theme}_far`, `bg_{theme}_near` | `bg_meadow_near` | Là giá trị (kiểu `string`) của thuộc tính map `parallaxFar`, `parallaxNear`; hệ số cuộn không nằm trong map mà theo mục 4.9 ([MASTER_SPEC.md](MASTER_SPEC.md) Phần 5.1) |
| Decor | `decor_{kind}` hoặc `decor_{kind}_{variant}` | `decor_tree`, `decor_tree_2` | `kind` = thuộc tính `kind` của object layer `decor` |
| Hiệu ứng | `fx_{name}` | `fx_portal` | Được phép bán trong suốt |
| Frame hiệu ứng | `{state}_{i}` | `spin_0` … `spin_5` | `fx_portal`: animation `fx_portal_spin` |
| UI vẽ trong canvas Phaser | `ui_{name}` | `ui_nameplate_bg` | GĐ1 chưa cần (UI GĐ1 là CSS) |
| Nhạc nền | `bgm_{theme}` | `bgm_village` | Giá trị thuộc tính map `music` |
| Tiếng hiệu ứng | `sfx_{name}` | `sfx_jump`, `sfx_ui_click` | Dùng chung mọi map |
| Tệp atlas thật | `apps/client/public/atlas/{key}.png` + `{key}.json` | `char_human_body_g0.png` | JSON dạng hash mà Phaser đọc được |

### 4.6 Quy tắc bảng màu

- Mỗi pixel là một màu đặc: không gradient mượt, không khử răng cưa. Alpha chỉ 0 hoặc 255 với sprite và tile; bán trong suốt chỉ dùng cho lớp hiệu ứng `fx_*`.
- Nguồn sáng từ trên-trái. Mỗi vật liệu có 3 sắc độ: sáng, gốc, tối. `races.ts` lưu màu gốc; sắc độ tính theo HSL: **sáng** = L + 12 điểm, H lệch 5° về phía vàng; **tối** = L − 15 điểm, H lệch 10° về phía tím-lam, S + 5 điểm. «Tím-lam» = hue 250°; H lệch theo cung ngắn nhất, không vượt hue đích; màu xám (S = 0) giữ nguyên H và S. Vật liệu nhân vật (da, tóc, áo, viền/đai, sừng; D-48): sắc độ tối có sàn L ≥ min(L viền + 4, (L viền + L gốc) / 2), để viền chọn lọc luôn tối hơn sắc độ tối và bóng tối của tóc đen, áo đen sắt không thành lỗ đen (`characterShades`, [ASSUMPTIONS.md](ASSUMPTIONS.md) A-278). Art thật có thể ghi đè bằng bộ ba màu cụ thể.
- Viền ngoài 1 pixel art, không dùng `#000000`; đường trong dùng sắc độ tối của vật liệu. Decor: viền `#1c1826`. Nhân vật (D-48): **viền chọn lọc**, màu viền theo vật liệu kề (da, tóc, áo, viền/đai, sừng): L = 42 % L gốc kẹp trong 7..32, H lệch 15° về tím-lam, S + 10; màu gần xám (chênh lệch max − min của R, G, B < 40, vd. trắng, ngà, bạc) lấy H 250°, S 20; kề nhiều vật liệu thì lấy màu tối nhất; mắt, nét mày và chi tiết khác dùng `#1c1826`. Nét mày, hàng mi dùng `#1c1826`; điểm sáng trong mắt `#ffffff` ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-277, A-278).
- Giới hạn số màu: texture nhân vật cuối ≤ 24 màu (kể cả viền và màu cố định); tileset ≤ 16 màu; parallax xa ≤ 8 màu; parallax gần ≤ 12 màu; mỗi decor ≤ 12 màu.
- Phân tầng tương phản từ xa tới gần: parallax xa nhạt nhất (độ bão hoà thấp, sáng) → parallax gần → tile mặt đất → nhân vật, cổng (bão hoà và tương phản cao nhất, có viền). Nhân vật phải nổi bật trên mọi nền.
- Không vẽ chữ vào texture; chữ hiển thị đi qua i18n ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-15).
- Mỗi màu là một hằng có tên trong code, không rải mã hex trong code vẽ.
- Không dùng tổ hợp màu hay trang phục gợi nhớ nhân vật nổi tiếng của tài sản trí tuệ của bên thứ ba; khi phân vân thì hỏi trưởng dự án và đối chiếu [LEGAL.md](LEGAL.md) mục 4.
- Mọi tộc, ở mọi giai đoạn: không phối võ phục màu cam với áo lót, đai hoặc cổ tay màu xanh lam (D-41, D-47, [LEGAL.md](LEGAL.md) mục 4).

### 4.7 Ba chủng tộc

Giá trị dưới đây là **đề xuất ban đầu**; giá trị chuẩn nằm trong `packages/shared/src/race/races.ts` khi có code (khi lệch, `races.ts` đúng và file này được sửa theo). GĐ1 mỗi tộc một tông da mặc định ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-23).

**Hướng chung (D-48):** cả 3 tộc mặc võ phục anime võ thuật: áo võ cộc tay hoặc sát nách, đai thắt nút buông 2 vạt, băng quấn cổ tay và cổ chân, giày vải (sắc độ tối của màu áo), khăn buộc trán tuỳ kiểu tóc. Tóc anime (nhọn, xù, buộc, rủ) được nhô tối đa 4 hàng trên đỉnh đầu; chỏm nhọn luôn vuốt hẳn về sau. Ba điều cấm về tóc ở [LEGAL.md](LEGAL.md) mục 4 (tóc vàng/hoàng kim ở kiểu nhọn/dựng, tóc đen nhiều chỏm toả đều, tóc dựng như ngọn lửa) được kiểm bằng unit test quét mọi tổ hợp preset ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-282); GĐ1 không tộc nào có màu tóc vàng/hoàng kim. Chi tiết vẽ từng tộc ở [ASSUMPTIONS.md](ASSUMPTIONS.md) A-284.

#### Nhân Tộc (`HUMAN`) — cân bằng, dễ chơi

- **Dáng:** cân đối, vai 8 pixel art (nữ 6), đứng thế thủ chân dang rộng.
- **Da:** tông người sáng ấm; sắc độ tối ngả hồng nâu, không ngả cam (ghi chú QA M2).
- **Tóc:** nhọn vuốt ngược về sau, ngắn xù kèm khăn buộc trán (2 dải khăn bay sau gáy), đuôi ngựa buộc cao, dài buộc thấp sau gáy (đuôi gọn rộng 2 pixel rủ sát lưng).
- **Trang phục:** võ phục cổ điển cộc tay, cổ áo vạt chéo lộ da chữ V, đai màu viền thắt nút ở hông trước, quần võ, băng quấn và giày vải.
- **Ràng buộc nguyên bản:** trang phục Nhân Tộc không dùng màu cam ở bất kỳ chỗ nào: màu chính, đai và viền (D-41; quy tắc chung cho mọi tộc ở mục 4.6, [LEGAL.md](LEGAL.md) mục 4). Kiểu tóc nhọn chỉ có chỏm vuốt về sau, không toả đều, không dựng thẳng (D-48).
- **Màu chủ đạo:** đỏ thẫm, lam chàm, xanh rêu với viền trắng hoặc đen (D-48); không có màu cam (D-41).
- **Chuyển động:** nhanh nhẹn, dứt khoát.

#### Linh Tộc (`SPIRIT`) — KI cao, hồi phục và hỗ trợ

- **Dáng:** thanh mảnh, eo thắt. Bóng đen ở 1×: mọi kiểu tóc có bờm tóc rộng 3–4 pixel phủ lưng (nam tới ngang vai, nữ tới hông), vạt áo choàng xoè; dáng nam thêm vạt khăn bay chéo sau lưng ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-185, A-283).
- **Hai dáng khác hẳn nhau (ghi chú QA M2):** nam vai 8, áo võ sát nách với dải khăn chéo ngực, đầu khăn bên kia bay chéo ra sau lưng (nhô 2–5 pixel sau lưng), hai vạt choàng tới gối xẻ đôi, xoè ra hai bên, lộ ống quần và băng cổ chân, tay trần có rune, bờm tóc ngắn tới ngang vai; nữ vai 6, eo 4, áo cộc tay với cổ tay áo loe màu viền (lộ cẳng tay có rune và băng cổ tay), áo choàng xoè chữ A dài tới mắt cá kéo đuôi ra sau, xẻ tà trước lộ chân trước (ống quần, băng cổ chân, giày võ), cổ áo cao, tóc xoã tới hông. Cả hai dáng giữ đủ võ phục chung của D-48 (cộc tay hoặc sát nách, băng cổ tay và cổ chân, giày võ).
- **Da:** bạc nhạt pha oải hương, phát sáng nhẹ (mặt tô sắc độ sáng rộng hơn các tộc khác, A-170).
- **Hoa văn:** rune phát quang màu ngọc lam giữa trán và trên cẳng tay. GĐ1 vẽ rune bằng pixel màu sáng đặc; hiệu ứng nhấp nháy là lớp `fx_*` riêng, thêm sau.
- **Tóc:** dài, điểm trang sức pha lê: dài thẳng kẹp pha lê, đuôi ngựa buộc cao kèm chuỗi hạt pha lê, tết dài một bên kèm vòng pha lê, mái nhọn vuốt ngược với bờm dài gợn sóng. Mái rẽ giữa chừa rune trên trán.
- **Trang phục:** võ phục pha áo choàng tu sĩ, vạt áo bay nhẹ và trễ nhịp khi di chuyển.
- **Ràng buộc nguyên bản:** không da xanh lá, không vật nhô như râu ăng-ten trên đầu ([LEGAL.md](LEGAL.md) mục 4).
- **Màu chủ đạo:** trắng ngà, tím nhạt, lam đêm với viền ngọc lam hoặc bạc.
- **Chuyển động:** mềm mại, lướt; tóc và vạt áo trễ nhịp.

#### Huyết Tộc (`BLOOD`) — sức đánh cao, HP thấp hơn

- **Dáng:** vai rộng 10 pixel art (nữ 8), thân chắc, tư thế hơi đổ người về trước, chân dang rộng hơn.
- **Da:** xám tro (tông đồng sẫm để dành cho lựa chọn tông da sau này), vân đỏ như mạch máu trên cánh tay trần và cổ.
- **Mặt:** mắt đỏ; hai sừng cong về trước màu xương, gốc dày 2 pixel, sừng gần cao 3 hàng, sừng xa 2 hàng trên đỉnh đầu, luôn vẽ đè lên mũ tóc (ghi chú QA M2: sừng cũ mảnh, khó nhận ra).
- **Tóc:** ngắn nhọn vuốt ngược, dài vuốt ngược giữa hai sừng, buộc đuôi thấp, tết hai bên.
- **Trang phục:** võ phục sát nách viền đỏ thẫm; giáp da thuộc đính gai xương, dây da và ống tay bọc xương **chỉ ở một vai (vai sau) và ống tay bên đó**, tay còn lại để trần lộ vân đỏ.
- **Ràng buộc nguyên bản:** không đuôi, không thiết bị đeo ở mắt, không giáp vai đối xứng kiểu "chiến binh vũ trụ" ([LEGAL.md](LEGAL.md) mục 4).
- **Màu chủ đạo:** đen sắt, xám thép, đồng sẫm với viền đỏ thẫm hoặc đen.
- **Chuyển động:** nặng, mạnh, bước dài.
- **Biến hình "Huyết Nộ" (GĐ5):** vân đỏ trên tay và cổ sáng rực, mắt phát sáng; thiết kế chi tiết và duyệt bản quyền ở GĐ5 ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-13).

#### Kiểu tóc (`hairStyle`)

Trong ngoặc là dáng tóc dùng cho điều cấm của [LEGAL.md](LEGAL.md) mục 4 (`appearance-rules.ts`, A-282): **nhọn**/**xù** = có chỏm nhô quá 1 hàng trên đỉnh đầu; **buộc**/**rủ** = không nhô quá 1 hàng.

| `hairStyle` | Nhân Tộc | Linh Tộc | Huyết Tộc |
|---|---|---|---|
| 0 | Nhọn vuốt ngược về sau (nhọn) | Dài thẳng, kẹp pha lê (rủ) | Ngắn nhọn vuốt ngược (nhọn) |
| 1 | Ngắn xù, khăn buộc trán (xù) | Đuôi ngựa buộc cao, chuỗi hạt pha lê (buộc) | Dài vuốt ngược giữa hai sừng (rủ) |
| 2 | Đuôi ngựa buộc cao (buộc) | Tết dài một bên, vòng pha lê (buộc) | Buộc đuôi thấp (buộc) |
| 3 | Dài buộc thấp sau gáy (buộc) | Mái nhọn vuốt ngược, bờm dài (nhọn) | Tết hai bên (buộc) |

Cả 4 kiểu tóc dùng được cho cả nam và nữ ở mọi tộc (D-40). Lớp tóc vẽ riêng cho từng dáng (mục 4.4) nên cùng một kiểu tóc ôm theo tỉ lệ đầu của dáng đó; dáng nữ tóc dài hơn. Đặc điểm nhận diện của tộc (rune, áo choàng, bờm tóc dài, sừng, vân đỏ, giáp xương một vai) giữ nguyên ở cả hai dáng.

#### Bảng màu (màu gốc, D-48)

Ô màu tóc và trang phục mới thay đúng các ô cũ, giữ số lựa chọn (4 màu tóc, 3 bộ trang phục), nên không đổi giao thức hay dữ liệu ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-281).

| Thành phần | Nhân Tộc | Linh Tộc | Huyết Tộc |
|---|---|---|---|
| Da (mặc định) | Sáng ấm `#e9c9b8` | Bạc oải hương `#d2cbeb` | Xám tro `#7b746e` |
| Mắt | Nâu sẫm `#5a3826` | Ngọc lam `#1fb5a8` | Đỏ tươi `#ff3d3d` |
| Màu cố định khác | — | Rune `#5fe3d2`, pha lê `#bff4ff` | Vân đỏ `#d0253a`, sừng và giáp xương `#cdbf9f` |
| `hairColor` 0 | Đen ánh lam `#23263a` | Trắng bạc `#ecebf5` | Đen ánh tím `#2a2433` |
| `hairColor` 1 | Nâu hạt dẻ `#7a4a2c` | Tím `#9b6ee0` | Đỏ thẫm `#a01c2e` |
| `hairColor` 2 | Đỏ son `#c8392b` | Ngọc lam `#44c9bd` | Bạc `#b4b6c2` |
| `hairColor` 3 | Lam đậm `#2f4fb0` | Lam đậm `#3f4fb5` | Trắng tro `#e8e6ee` |
| `outfitColor` 0 (chính / viền) | Đỏ thẫm `#c0263a` / trắng `#eeeff5` | Trắng ngà `#f1ecdf` / ngọc lam `#2fb5a5` | Đen sắt `#3b3746` / đỏ thẫm `#b3202e` |
| `outfitColor` 1 (chính / viền) | Lam chàm `#3346a8` / trắng `#eeeff5` | Tím nhạt `#b9a3e3` / bạc `#c8cbd8` | Xám thép `#565b66` / đỏ thẫm `#b3202e` |
| `outfitColor` 2 (chính / viền) | Xanh rêu `#5b8a3c` / đen `#2c2833` | Lam đêm `#2c3570` / ngọc lam `#2fb5a5` | Đồng sẫm `#6e4a2c` / đen `#2c2833` |

#### Ghi chú GĐ2+ (D-48, chưa làm ở GĐ1)

- Màu hào quang tụ KI theo tộc: Nhân Tộc trắng–lam nhạt, Linh Tộc ngọc lam, Huyết Tộc đỏ thẫm. **Cấm** hào quang vàng/hoàng kim ([LEGAL.md](LEGAL.md) mục 4). Hào quang là lớp `fx_*` bán trong suốt riêng, không vẽ vào sheet nhân vật.
- Chiêu năng lượng (tư thế ra chiêu, hiệu ứng, tên chiêu) thiết kế và đặt tên nguyên bản ở GĐ2/GĐ5, đối chiếu [LEGAL.md](LEGAL.md) mục 4.
- Bụi đất khi tiếp đất: backlog GĐ2 (mục 4.3, A-280).

### 4.8 Tileset và bản đồ

- Ô vẽ 16×16 pixel art; texture đã phóng ×2 thành ô 32×32 px, khớp `tilewidth`/`tileheight` = 32 của map.
- Mỗi ô có viền đùn (extrude) 1 px lặp lại pixel ở mép; tileset trong Tiled khai báo `margin = 1`, `spacing = 2`. `tiles_{theme}`: lưới 8 cột, 16 ô (ảnh 272×68). Riêng `tiles_collision` chỉ có 2 cột, 2 ô (ảnh 68×34): Tiled đếm số ô từ kích thước ảnh, nên 8 cột sẽ thành 8 ô và gid 3..8 trùng `tiles_{theme}` (`firstgid = 3`).
- Chỉ số ô **chỉ được thêm vào cuối**, không bao giờ đổi thứ tự (đổi thứ tự làm hỏng các `.tmj` đã vẽ). Thứ tự 16 ô của `tiles_{theme}` dùng chung cho mọi theme, nguồn duy nhất là `ThemeTile` trong `packages/shared/src/map/tileset-layout.ts` (gid = 3 + chỉ số): 0 `GROUND_TOP`, 1 `GROUND_FILL`, 2 `GROUND_TOP_LEFT`, 3 `GROUND_TOP_RIGHT`, 4 `GROUND_SIDE_LEFT`, 5 `GROUND_SIDE_RIGHT`, 6 `GROUND_DEEP`, 7 `PATH_TOP`, 8 `PLATFORM_LEFT`, 9 `PLATFORM_MID`, 10 `PLATFORM_RIGHT`, 11 `FENCE`, 12 `BUSH`, 13 `GRASS_TUFT`, 14 `FLOWERS`, 15 `PEBBLES`.
- Tileset nhúng trong `.tmj`, tên tileset = texture key ([ASSUMPTIONS.md](ASSUMPTIONS.md) A-22).
- Mỗi map dùng 2 tileset: `tiles_collision` đặt **đầu tiên** (`firstgid = 1`, nên giá trị ô ở layer `collision` đúng bằng 1 = rắn, 2 = platform một chiều) và `tiles_{theme}` (`firstgid = 3`) cho các layer hiển thị `background_decor`, `ground`, `foreground_decor`.
- `tiles_collision` gồm 2 ô: đỏ bán trong suốt (rắn) và vàng có vạch ngang phía trên (platform một chiều). Chỉ dùng trong Tiled và lớp debug ở dev; game không tải tileset này.
- Ô platform một chiều: mặt trên dày 3 pixel art có viền sáng, phần dưới thưa hoặc hở, để người chơi hiểu có thể nhảy xuyên từ dưới lên.
- Layer `ground` phải khớp `collision`: mọi ô rắn có hình ô đặc; không vẽ ô trông như đất ở chỗ không có collision.
- Ảnh PNG để chỉnh trong Tiled được xuất từ bộ sinh procedural (công cụ xuất dự kiến có ở GĐ1, trong `tools/`) vào `packages/shared/content/maps/tilesets/{key}.png`, cùng bố cục `margin`/`spacing` ở trên.

| Theme | Map | Cảm giác | Màu gốc chính |
|---|---|---|---|
| `village` | `dawn_village` — Làng Bình Minh | Làng yên bình lúc bình minh, đường đất, nhà gỗ mái ngói, vùng an toàn | Cỏ `#5e9b4c`, đất `#8a5a3b`, đá lát `#a39a8c`, gỗ `#9b6a3f` |
| `meadow` | `windy_meadow` — Đồng Cỏ Gió | Đồng cỏ lộng gió, đồi thoải, platform nhiều tầng bằng gỗ và đá phiến | Cỏ `#6db347`, đất `#7a5233`, đá phiến `#8c7b6a`, gỗ `#9b6a3f` |

### 4.9 Nền parallax

| Key | Kích thước (pixel art) | Hiển thị (px thế giới) | `scrollFactor` | Nội dung |
|---|---|---|---|---|
| `bg_village_far` | 384×320 | 768×640 | 0.15 | Trời bình minh theo dải màu: cam đào `#f6b38a` ở chân trời → hồng nhạt `#e9a0b4` → lam nhạt `#9ec3e6`; dãy núi xa tím oải hương `#a59ac9` |
| `bg_village_near` | 384×160 | 768×320 | 0.45 | Đồi xanh rêu `#6f9a5a`, hàng cây và mái nhà xa, khói bếp |
| `bg_meadow_far` | 384×320 | 768×640 | 0.15 | Trời ban ngày `#8fd0f0` → `#cdebf7`, mây dải dài màu trắng, đồi xa lam nhạt |
| `bg_meadow_near` | 384×160 | 768×320 | 0.45 | Đồi cỏ xanh tươi `#7bbf4e`, cỏ nghiêng theo gió, hoa dại vàng nhạt |

- Lặp ngang liền mạch (mép trái khớp mép phải); hiển thị bằng TileSprite với `tileScale = ART_SCALE`.
- Lớp xa phủ hết chiều cao nhìn thấy (640 px thế giới); lớp gần neo ở đáy.
- Trời vẽ theo dải (≤ 8 dải màu); chỉ lớp xa được dùng dither ở ranh giới dải.

### 4.10 Decor và hiệu ứng

| Key | Kích thước (pixel art) | Ghi chú |
|---|---|---|
| `decor_tree` | 48×64 | Gốc `(0.5, 1)` đặt tại điểm object; dùng ở cả hai map |
| `decor_house` | 96×80 | Nhà gỗ mái ngói, cửa sổ ánh vàng ấm |
| `decor_sign` | 16×24 | Biển chỉ đường không có chữ; nếu cần chữ thì hiển thị bằng text qua i18n |
| `decor_rock` | 24×16 | Đá phiến xám ấm |
| `fx_portal` | 32×48, 6 frame xếp một hàng cách 2 px (ảnh 202×48), frame `spin_{i}` | Xoáy sáng ngọc lam và trắng, 10 FPS lặp, blend cộng (ADD); đặt ở giữa cạnh dưới vùng portal |

### 4.11 Giao diện (CSS)

- UI GĐ1 là React + CSS, không dùng ảnh bitmap; icon là SVG viết tay trên lưới 24×24, nét 2 px.
- Biến CSS (tiền tố `--dw-`), khai báo một lần ở `:root`:

```css
:root {
  --dw-font-ui: "Be Vietnam Pro", system-ui, "Segoe UI", Roboto, "Noto Sans", Arial, sans-serif; /* font đầu tiên chỉ có khi AS-008 được thêm */
  --dw-color-bg: #14121c;
  --dw-color-panel: rgba(24, 20, 36, 0.86);
  --dw-color-panel-border: #5c4f86;
  --dw-color-text: #f3efe6;
  --dw-color-text-muted: #b8b1c8;
  --dw-color-accent: #46c1b5;
  --dw-color-warning: #e8a93b;
  --dw-color-danger: #e0524f;
  --dw-color-hp: #d94a4a;
  --dw-color-ki: #3f9fe0;
  --dw-color-exp: #d9b23a;
  --dw-radius: 4px;
  --dw-border: 2px;
  --dw-touch-min: 48px;
}
```

- Thanh HP/KI/EXP: nền tối, viền `--dw-border`, phần đầy là một màu phẳng kèm 1 đường sáng phía trên; con số hiển thị đè trên thanh.
- Màu `system-notice` theo `kind`: `info` → accent, `warning` → warning, `maintenance` → danger, `event` → exp.
- Chữ trên panel có độ tương phản tối thiểu 4,5 : 1. Nút cảm ứng ≥ 48×48 CSS px; ô nhập `font-size` ≥ 16px.
- Chuỗi kiểm tra font tiếng Việt (bắt buộc hiển thị đúng trước khi thêm font): `Ăn quả nhớ kẻ trồng cây — ẮẰẲẴẶ ẤẦẨẪẬ ĐđƠỚỜỞỠỢ ƯỨỪỬỮỰ ýỳỷỹỵ ỆẾỀỂỄ ỘỐỒỔỖ`.

### 4.12 Ngân sách texture và tải theo map

`map-asset-manifest.ts` khai báo texture cần cho từng map; vào map mới chỉ tải phần còn thiếu, rời map thì giải phóng texture không dùng chung.

| Map | Texture | Dùng chung với map khác |
|---|---|---|
| `dawn_village` | `tiles_village`, `bg_village_far`, `bg_village_near`, `decor_house`, `decor_sign`, `decor_tree`, `fx_portal` | `decor_tree`, `fx_portal` |
| `windy_meadow` | `tiles_meadow`, `bg_meadow_far`, `bg_meadow_near`, `decor_rock`, `decor_tree`, `fx_portal` | `decor_tree`, `fx_portal` |

- Texture nhân vật không thuộc manifest map; sinh lười theo entity trong AOI và preview (mục 4.4, D-40).
- Nhạc nền `bgm_{theme}` sinh khi vào map theo thuộc tính `music` và giải phóng khi rời map; tiếng hiệu ứng `sfx_*` dùng chung mọi map, sinh một lần (mục 3, "Âm thanh GĐ1").
- Ngân sách bộ nhớ GPU (RGBA): texture của một map (không tính nhân vật) ≤ 2 MB; mỗi texture nhân vật đã phối màu ≤ 300 KB.

### 4.13 Duyệt mỹ thuật

- Cuối GĐ1: chụp màn hình 3 tộc × 2 dáng (nam, nữ, D-40) ở đủ 5 trạng thái GĐ1 trên cả hai map, kèm bảng màu mục 4.7, gửi trưởng dự án duyệt ([ASSUMPTIONS.md](ASSUMPTIONS.md) Q-04).
- Rủi ro preset tóc đen chỏm nhọn + võ phục cam (QA-P0-19) đã xử lý bằng D-41 (trang phục Nhân Tộc không còn màu cam) và D-48 (chỏm nhọn chỉ vuốt về sau, không toả đều; không tóc vàng ở kiểu nhọn/dựng). Khi duyệt cuối GĐ1 (Q-04) vẫn xem riêng các preset Nhân Tộc `hairStyle` 0 và 1 với tóc đen ánh lam, đối chiếu ràng buộc nguyên bản ở mục 4.7 cùng [LEGAL.md](LEGAL.md) mục 4.
- Sau commit D-48, QA chụp lại màn tạo nhân vật; Q-04 (người dùng duyệt ảnh) vẫn mở.
- Khi chưa duyệt, placeholder vẫn dùng cho dev và test; mọi thay đổi bảng màu hay kích thước khung sau khi duyệt phải cập nhật file này.

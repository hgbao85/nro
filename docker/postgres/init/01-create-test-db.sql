-- Tạo DB cho `pnpm test:e2e` (D-04). Chỉ chạy khi volume Postgres còn trống.
-- File phải giữ line ending LF (D-24, .gitattributes).
CREATE DATABASE dragonworld_test OWNER dw;

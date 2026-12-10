// Số lần lặp của các ca "10/10 lần" (NT1-30, NT1-51): biến `DW_REPEAT` (số nguyên ≥ 1, mặc định 1)
// chỉ do spec đọc, không bao giờ do code của app. Mỗi lần lặp là một test riêng (fixture dọn sau từng lần, báo cáo đếm
// được bao nhiêu lần đạt).

/** `DW_REPEAT` của tiến trình; giá trị sai → dừng với thông báo nêu tên biến. */
export function repeatCount(): number {
  const raw = process.env.DW_REPEAT?.trim();
  if (raw === undefined || raw === '') return 1;
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n < 1) throw new Error(`DW_REPEAT="${raw}" không hợp lệ (số nguyên ≥ 1)`);
  return n;
}

/** Hậu tố tên test của từng lần lặp: `['']` khi chạy 1 lần, `[' (lần 1/10)', …]` khi `DW_REPEAT=10`. */
export function repeatSuffixes(): string[] {
  const n = repeatCount();
  if (n === 1) return [''];
  return Array.from({ length: n }, (_, i) => ` (lần ${i + 1}/${n})`);
}

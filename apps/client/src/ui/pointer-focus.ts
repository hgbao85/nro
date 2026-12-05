// Nút điều khiển của màn Game (HUD, menu cảm ứng, toàn màn hình) không nhận focus khi bấm chuột hoặc chạm (A-274):
// `preventDefault` ở `mousedown` giữ focus ở chỗ cũ (thường là body) mà `click` vẫn chạy. Nhờ vậy khi cửa sổ đóng,
// `Modal` trả focus về chỗ cũ chứ không về nút vừa bấm, và Enter (phím chat, MASTER_SPEC Phần 18) không kích hoạt lại
// nút. Người dùng bàn phím vẫn Tab tới nút và dùng Enter như thường.
export function keepFocusOnPointerDown(e: { preventDefault(): void }): void {
  e.preventDefault();
}

// Đồng hồ React của khung chat, cùng đồng hồ `performance.now()` với `ChatLine.receivedAt`, `sentAt` và
// `ChatNotice.until` (state/chat-store.ts). Chỉ hẹn giờ khi cần: xem nhanh chỉ chạy khi còn dòng đang hiện, đếm ngược
// chỉ chạy khi có thông báo có hạn; không có gì để đếm thì không có bộ hẹn giờ nào.
import { useEffect, useReducer, useRef } from 'react';

const bump = (n: number): number => n + 1;

/** Render lại mỗi `intervalMs` (null: không hẹn giờ); trả `performance.now()` đọc lúc render. */
export function useNow(intervalMs: number | null): number {
  const [, rerender] = useReducer(bump, 0);
  useEffect(() => {
    if (intervalMs === null) return undefined;
    const timer = setInterval(rerender, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return performance.now();
}

/**
 * Đếm ngược tới `until` theo giây làm tròn lên: render lại đúng lúc số giây đổi, tới `until` thì gọi `onExpire`
 * (bản mới nhất). `until = null`: không hẹn giờ. Trả `performance.now()` đọc lúc render.
 */
export function useCountdown(until: number | null, onExpire: () => void): number {
  const [renders, rerender] = useReducer(bump, 0);
  const expireRef = useRef(onExpire);
  useEffect(() => {
    expireRef.current = onExpire;
  });
  useEffect(() => {
    if (until === null) return undefined;
    const remaining = until - performance.now();
    if (remaining <= 0) {
      expireRef.current();
      return undefined;
    }
    // Lần đổi số giây kế tiếp của ceil(remaining / 1000), hoặc chính `until`. `renders` trong deps: hẹn lại sau mỗi
    // lần render do chính bộ đếm gây ra.
    const step = remaining % 1000 === 0 ? 1000 : remaining % 1000;
    const timer = setTimeout(() => {
      if (performance.now() >= until) expireRef.current();
      else rerender();
    }, step);
    return () => clearTimeout(timer);
  }, [until, renders]);
  return performance.now();
}

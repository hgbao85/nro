// Chống bấm gửi 2 lần (P1-37, QA TC-P1-AUTH-19): cờ ref chặn ngay cả khi hai cú bấm tới trước lần render kế tiếp.
import { useCallback, useRef, useState } from 'react';

export interface SubmitGuard {
  pending: boolean;
  run: (task: () => Promise<void>) => Promise<void>;
}

export function useSubmitGuard(): SubmitGuard {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const run = useCallback(async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      await task();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);
  return { pending, run };
}

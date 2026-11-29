// Tải điều khoản hiện hành cho màn Đăng ký: cần `version` để gửi `termsVersion` (PROTOCOL.md mục 10.5).
import type { TermsResponse } from '@dw/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../net/clients';

export type TermsState = { kind: 'loading' } | { kind: 'ready'; terms: TermsResponse } | { kind: 'failed' };

export function useTerms(): { state: TermsState; reload: () => Promise<TermsResponse | null> } {
  const [state, setState] = useState<TermsState>({ kind: 'loading' });
  const reload = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const terms = await api.getTerms();
      setState({ kind: 'ready', terms });
      return terms;
    } catch {
      setState({ kind: 'failed' });
      return null;
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { state, reload };
}

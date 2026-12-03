import { useEffect, useState } from 'react';

import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { LocalRecords } from '@/records/store';

export type RecordsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; knowledge: PersonalKnowledge; records: LocalRecords };

export function useRecords(): RecordsState {
  const [state, setState] = useState<RecordsState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let close: (() => Promise<void>) | null = null;
    openKnowledgeEngine()
      .then((opened) => {
        close = opened.close;
        if (cancelled) {
          void opened.close();
          return;
        }
        setState({
          status: 'ready',
          knowledge: opened.knowledge,
          records: opened.knowledge.records(),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setState({ status: 'error' });
        }
      });
    return () => {
      cancelled = true;
      void close?.();
    };
  }, []);

  return state;
}

import { useEffect, useRef, useState } from 'react';

import { resolveDocumentContext } from '@/contextual/resolveContext';
import type { DocumentContext } from '@/contextual/types';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';

type ToolContextState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; context: DocumentContext };

export function useToolContext(documentId: string, cardStableKey?: string): ToolContextState {
  const [state, setState] = useState<ToolContextState>({ status: 'loading' });
  const closeRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (!documentId) {
      return;
    }

    let cancelled = false;

    void (async () => {
      setState({ status: 'loading' });
      let active: { close: () => Promise<void> } | null = null;
      try {
        const opened = await openKnowledgeEngine();
        active = opened;
        closeRef.current = opened.close;
        const context = await resolveDocumentContext(opened.knowledge, documentId, cardStableKey);
        if (cancelled) {
          await opened.close();
          return;
        }
        if (!context) {
          await opened.close();
          closeRef.current = null;
          setState({ status: 'error' });
          return;
        }
        setState({ status: 'ready', context });
      } catch {
        await active?.close();
        closeRef.current = null;
        if (!cancelled) {
          setState({ status: 'error' });
        }
      }
    })();

    return () => {
      cancelled = true;
      const close = closeRef.current;
      closeRef.current = null;
      void close?.();
    };
  }, [cardStableKey, documentId]);

  if (!documentId) {
    return { status: 'error' };
  }

  return state;
}
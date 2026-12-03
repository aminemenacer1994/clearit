import { type Href, router } from 'expo-router';
import { useCallback } from 'react';

import type { StuckRecoveryAction } from '@/stuck/types';

type Options = {
  onDeckIntent?: (intent: NonNullable<StuckRecoveryAction['deckIntent']>) => void;
  onRetry?: () => void;
  onResume?: () => void;
};

export function useStuckRecovery({ onDeckIntent, onRetry, onResume }: Options) {
  return useCallback(
    (action: StuckRecoveryAction) => {
      if (action.kind === 'resume') {
        onResume?.();
        return;
      }
      if (action.kind === 'retry') {
        onRetry?.();
        onResume?.();
        return;
      }
      if (action.kind === 'deck-intent' && action.deckIntent) {
        onDeckIntent?.(action.deckIntent);
        onResume?.();
        return;
      }
      if (action.kind === 'route' && action.pathname) {
        router.push({
          pathname: action.pathname,
          params: action.params,
        } as Href);
        onResume?.();
      }
    },
    [onDeckIntent, onResume, onRetry],
  );
}
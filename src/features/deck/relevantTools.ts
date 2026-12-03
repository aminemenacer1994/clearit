import type { FeatureKey } from '@/entitlements/types';
import { textBlobFromCards } from '@/intent/infer';
import { matchingFeatureKeys } from '@/intent/toolPatterns';
import type { DeckCard } from '@/swipe/types';

/** Up to three tools that match the wording already on the cards. */
export function relevantToolsForCards(cards: DeckCard[]): FeatureKey[] {
  return matchingFeatureKeys(textBlobFromCards(cards)).slice(0, 3) as FeatureKey[];
}

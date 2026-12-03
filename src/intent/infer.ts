import type { DeckCard } from '@/swipe/types';

import { matchingFeatureKeys } from '@/intent/toolPatterns';
import type { UserIntentionId } from '@/intent/types';

const INTENTION_RULES: { id: UserIntentionId; pattern: RegExp }[] = [
  {
    id: 'exit',
    pattern: /\b(cancel|cancellation|terminate|notice period|penalty|break clause|opt out|unsubscribe)\b/i,
  },
  {
    id: 'worth',
    pattern: /\b(worth|value|compare|versus|options|quote|estimate|invoice|price|fee|cost)\b/i,
  },
  {
    id: 'unstuck',
    pattern: /\b(confus|unclear|missing|form|field|don'?t understand|what does|means)\b/i,
  },
  {
    id: 'next',
    pattern: /\b(reply|respond|deadline|due|remind|follow up|action|next step|by \d{1,2})\b/i,
  },
];

export function textBlobFromCards(cards: DeckCard[]): string {
  return cards
    .map((card) => [card.category, card.heading, card.explanation, ...card.facts, ...card.warnings].join(' '))
    .join('\n');
}

/** Up to two intentions the wording on the cards may relate to — suggestions only. */
export function inferSuggestedIntentions(input: { text?: string; cards?: DeckCard[] }): UserIntentionId[] {
  const blob = [input.text ?? '', input.cards ? textBlobFromCards(input.cards) : ''].filter(Boolean).join('\n');
  if (!blob.trim()) {
    return [];
  }
  const fromRules = INTENTION_RULES.filter((rule) => rule.pattern.test(blob)).map((rule) => rule.id);
  const features = matchingFeatureKeys(blob);
  const fromFeatures: UserIntentionId[] = [];
  if (features.includes('protect') || features.includes('ask')) {
    fromFeatures.push('exit');
  }
  if (features.includes('truecost') || features.includes('decision')) {
    fromFeatures.push('worth');
  }
  if (features.includes('forms') || features.includes('ask')) {
    fromFeatures.push('unstuck');
  }
  if (features.includes('reply')) {
    fromFeatures.push('next');
  }
  const merged: UserIntentionId[] = [];
  for (const id of [...fromRules, ...fromFeatures]) {
    if (!merged.includes(id)) {
      merged.push(id);
    }
    if (merged.length >= 2) {
      break;
    }
  }
  return merged;
}
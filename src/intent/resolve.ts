import type { FeatureKey } from '@/entitlements/types';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { actionsForIntention } from '@/intent/catalog';
import { textBlobFromCards } from '@/intent/infer';
import { matchingFeatureKeys } from '@/intent/toolPatterns';
import type { IntentActionSpec, UserIntentionId } from '@/intent/types';
import type { DeckCard } from '@/swipe/types';

export type ResolvedIntentActions = {
  userIntention: UserIntentionId | null;
  suggestedIntentions: UserIntentionId[];
  forUser: IntentActionSpec[];
  suggested: IntentActionSpec[];
};

function featureApplicable(action: IntentActionSpec, featureHits: FeatureKey[]): boolean {
  if (action.kind === 'deck') {
    return true;
  }
  if (action.id === 'reminder' || action.id === 'case' || action.id === 'daily-clear' || action.id === 'recall') {
    return true;
  }
  if (action.feature === 'crosscheck') {
    return true;
  }
  if (action.feature) {
    return featureHits.includes(action.feature);
  }
  return true;
}

function filterEnabled(actions: IntentActionSpec[]): IntentActionSpec[] {
  const entitlements = readEntitlementFixture('pro');
  return actions.filter((action) => {
    if (!action.feature) {
      return true;
    }
    if (action.feature === 'crosscheck') {
      return isFeatureEnabled(entitlements, 'crosscheck');
    }
    return isFeatureEnabled(entitlements, action.feature);
  });
}

export function resolveIntentActions(input: {
  userIntention: UserIntentionId | null;
  suggestedIntentions: UserIntentionId[];
  cards: DeckCard[];
  extraText?: string;
}): ResolvedIntentActions {
  const blob = [input.extraText ?? '', textBlobFromCards(input.cards)].filter(Boolean).join('\n');
  const featureHits = matchingFeatureKeys(blob);

  const forUser = input.userIntention
    ? filterEnabled(
        actionsForIntention(input.userIntention).filter((action) => featureApplicable(action, featureHits)),
      )
    : [];

  const suggestedPool: IntentActionSpec[] = [];
  for (const intention of input.suggestedIntentions) {
    if (intention === input.userIntention) {
      continue;
    }
    for (const action of actionsForIntention(intention)) {
      if (featureApplicable(action, featureHits)) {
        suggestedPool.push(action);
      }
    }
  }
  const seen = new Set(forUser.map((a) => a.id));
  const suggested = filterEnabled(suggestedPool.filter((action) => !seen.has(action.id)));

  return {
    userIntention: input.userIntention,
    suggestedIntentions: input.suggestedIntentions,
    forUser,
    suggested,
  };
}
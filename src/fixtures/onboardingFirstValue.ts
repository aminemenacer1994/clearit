import { buildReplyDraft } from '@/contextual/reply';
import type { DocumentContext } from '@/contextual/types';
import { onboardingBroadbandCards } from '@/fixtures/onboardingBroadband';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';

export const ONBOARDING_EXAMPLE_SUMMARY = {
  headline: "That's much clearer.",
  additionalMonthlyCost: 'GBP 5',
  additionalAnnualCost: 'GBP 60, assuming 12 months',
} as const;

const exampleCard = onboardingBroadbandCards[0]!;

function exampleDocumentContext(): DocumentContext {
  return {
    documentId: 'onboarding-example-local',
    title: exampleCard.heading,
    text: exampleCard.explanation,
    facts: [],
    evidence: exampleCard.evidence.map((item) => ({
      id: item.id,
      label: item.label,
      excerpt: item.detail,
    })),
    focusHeading: exampleCard.heading,
    focusSummary: 'The monthly price increases from £24 to £29.',
  };
}

/** Demonstration reply only — never persisted or sent. */
export function onboardingExampleReplyBody(): string {
  return buildReplyDraft(exampleDocumentContext(), 'neutral', 'request-info').body;
}

export const ONBOARDING_EXAMPLE_REMINDER = {
  note: 'Review the renewal price before it takes effect.',
  dueLabel: '7 days before your next bill',
  disclaimer: 'Example only. This reminder was not saved and will not appear in Daily Clear.',
} as const;

export function onboardingExampleActionsAvailable(): { reply: boolean; reminder: boolean } {
  const entitlements = readEntitlementFixture('free');
  return {
    reply: isFeatureEnabled(entitlements, 'reply'),
    reminder: true,
  };
}
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inferSuggestedIntentions } from '@/intent/infer';
import { layoutContextualActions } from '@/intent/layoutActions';
import { buildWhatMatters, identifyMissingInformation } from '@/intent/reviewSummary';
import { resolveIntentActions } from '@/intent/resolve';
import type { DeckCard } from '@/swipe/types';

function card(partial: Partial<DeckCard>): DeckCard {
  return {
    id: 'card',
    category: 'Note',
    heading: 'A point',
    explanation: 'Plain wording.',
    simplifyVariants: ['Short.'],
    facts: [],
    evidence: [],
    warnings: [],
    ...partial,
  };
}

describe('inferSuggestedIntentions', () => {
  it('suggests exit when cancellation wording appears', () => {
    const ids = inferSuggestedIntentions({
      cards: [card({ explanation: 'You may cancel with 30 days notice.' })],
    });
    assert.ok(ids.includes('exit'));
  });

  it('suggests next when a reply is mentioned', () => {
    const ids = inferSuggestedIntentions({
      cards: [card({ explanation: 'Please reply to this letter by Friday.' })],
    });
    assert.ok(ids.includes('next'));
  });
});

describe('resolveIntentActions', () => {
  it('filters contextual tools to those matching card wording', () => {
    const resolved = resolveIntentActions({
      userIntention: 'exit',
      suggestedIntentions: [],
      cards: [card({ explanation: 'Monthly rent and a cancellation clause.' })],
    });
    const ids = resolved.forUser.map((a) => a.id);
    assert.ok(ids.includes('protect') || ids.includes('truecost'));
    assert.equal(resolved.suggested.length, 0);
  });

  it('keeps user and suggested actions separate', () => {
    const resolved = resolveIntentActions({
      userIntention: 'unstuck',
      suggestedIntentions: ['next'],
      cards: [card({ explanation: 'Please reply by Monday.' })],
    });
    assert.ok(resolved.forUser.some((a) => a.id === 'explain'));
    assert.ok(resolved.suggested.some((a) => a.id === 'reply'));
  });
});

describe('layoutContextualActions', () => {
  it('promotes reply when a deadline is present', () => {
    const blob = 'Please reply by Friday.';
    const layout = layoutContextualActions({
      forUser: [{ id: 'reply', intention: 'next', label: 'Write a reply', hint: 'Draft', kind: 'contextual-tool', feature: 'reply' }],
      suggested: [],
      userIntention: 'next',
      blob,
      phase: 'complete',
    });
    assert.equal(layout.primary?.id, 'reply');
    assert.equal(layout.primary?.timeSensitive, true);
    assert.ok(layout.secondary.length <= 3);
  });

  it('drops in-deck-only actions after review', () => {
    const layout = layoutContextualActions({
      forUser: [
        { id: 'explain', intention: 'unstuck', label: 'Keep reading', hint: 'Deck', kind: 'deck' },
        { id: 'ask', intention: 'unstuck', label: 'Ask', hint: 'Questions', kind: 'contextual-tool', feature: 'ask' },
      ],
      suggested: [],
      userIntention: 'unstuck',
      blob: 'unclear wording',
      phase: 'complete',
    });
    assert.notEqual(layout.primary?.id, 'explain');
    assert.equal(layout.primary?.id, 'ask');
  });
});

describe('reviewSummary', () => {
  it('prioritises deadline wording in what matters', () => {
    const matters = buildWhatMatters(
      [card({ heading: 'Notice', warnings: ['Reply due by 12 May'], explanation: 'Standard terms.' })],
      {},
    );
    assert.match(matters.body, /deadline/i);
    assert.equal(matters.hasDeadline, true);
  });

  it('names cards with missing information', () => {
    const missing = identifyMissingInformation([
      card({ heading: 'Deposit amount', explanation: 'The deposit amount is not stated.' }),
    ]);
    assert.ok(missing.some((line) => line.includes('Deposit')));
  });
});
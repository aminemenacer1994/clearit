import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { relevantToolsForCards } from '@/features/deck/relevantTools';
import type { DeckCard } from '@/swipe/types';

function card(partial: Partial<DeckCard>): DeckCard {
  return {
    id: 'card',
    category: 'Note',
    heading: 'A point',
    explanation: 'Plain wording with nothing to act on.',
    simplifyVariants: ['Short.', 'Shorter.'],
    facts: [],
    evidence: [],
    warnings: [],
    ...partial,
  };
}

describe('relevantToolsForCards', () => {
  it('returns nothing when the cards do not mention a tool', () => {
    assert.deepEqual(relevantToolsForCards([card({})]), []);
  });

  it('keeps at most three tools, in a stable order', () => {
    const tools = relevantToolsForCards([
      card({
        category: 'Housing',
        heading: 'Notice and rent',
        explanation: 'The lease sets a notice period, a monthly rent, and a form to request an appeal.',
        facts: ['Missing receipts'],
      }),
    ]);
    assert.deepEqual(tools, ['truecost', 'protect', 'forms']);
  });

  it('offers a reply when the point is a letter', () => {
    assert.deepEqual(
      relevantToolsForCards([card({ explanation: 'Please reply to this letter.' })]),
      ['reply'],
    );
  });
});

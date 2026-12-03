import assert from 'node:assert/strict';
import test from 'node:test';

import { extractLocalCardSeeds } from '@/knowledge/localExtractor';

test('extractLocalCardSeeds turns obligations into cards with evidence', () => {
  const text = 'Rent is £1,200 per month. You must give 60 days written notice before moving out.';
  const cards = extractLocalCardSeeds(text);
  assert.ok(cards.length >= 2);
  assert.ok(cards.some((card) => card.category === 'Housing'));
  assert.ok(cards.every((card) => card.evidence.length > 0));
});

test('extractLocalCardSeeds returns a fallback card for plain text', () => {
  const cards = extractLocalCardSeeds('Hello from a note without amounts.');
  assert.equal(cards.length, 1);
  assert.equal(cards[0]?.stableKey, 'local-fallback');
});
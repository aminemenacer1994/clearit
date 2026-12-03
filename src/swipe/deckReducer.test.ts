import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sampleDeckCards } from '@/fixtures/deck';
import { getExplanationText, getUpcomingCards, isSimplestExplanation } from '@/swipe/deckSelectors';
import {
  applyDeckIntent,
  closeEvidence,
  commitDeckIntent,
  createInitialDeckState,
  intentForDirection,
} from '@/swipe/deckReducer';

describe('deckReducer intents', () => {
  it('maps swipe directions to fixed intents', () => {
    assert.equal(intentForDirection('left'), 'simplify');
    assert.equal(intentForDirection('right'), 'understood');
    assert.equal(intentForDirection('up'), 'bookmark');
    assert.equal(intentForDirection('down'), 'evidence');
  });

  it('simplifies in place without advancing', () => {
    let state = createInitialDeckState(sampleDeckCards);
    const first = applyDeckIntent(state, 'simplify');
    assert.equal(first.ok, true);
    state = first.state;
    assert.equal(state.snapshot.cardIndex, 0);
    assert.equal(state.snapshot.explanationLevels['lease-1'], 1);
    const again = applyDeckIntent(state, 'simplify');
    state = again.state;
    assert.equal(state.snapshot.explanationLevels['lease-1'], 2);
    const third = applyDeckIntent(state, 'simplify');
    assert.equal(third.ok, true);
    assert.equal(third.state.snapshot.cardIndex, 0);
    assert.equal(third.state.snapshot.explanationLevels['lease-1'], 2);
  });

  it('advances on understood and completes on final card', () => {
    let state = createInitialDeckState(sampleDeckCards);
    for (let i = 0; i < sampleDeckCards.length - 1; i += 1) {
      const result = applyDeckIntent(state, 'understood');
      assert.equal(result.ok, true);
      state = result.state;
      assert.equal(state.snapshot.cardIndex, i + 1);
    }
    const complete = applyDeckIntent(state, 'understood');
    assert.equal(complete.ok, true);
    assert.equal(complete.state.snapshot.completed, true);
  });

  it('undoes previous snapshot including simplify level', () => {
    let state = createInitialDeckState(sampleDeckCards);
    state = applyDeckIntent(state, 'simplify').state;
    assert.equal(state.undoStack.length, 1);
    const undone = applyDeckIntent(state, 'undo');
    assert.equal(undone.ok, true);
    assert.equal(undone.state.snapshot.explanationLevels['lease-1'] ?? 0, 0);
    assert.equal(undone.state.undoStack.length, 0);
  });

  it('blocks duplicate actions while busy', () => {
    let state = { ...createInitialDeckState(sampleDeckCards), busy: true };
    const blocked = applyDeckIntent(state, 'understood');
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.reason, 'Animation in progress');
    }
  });

  it('bookmark stays on card and duplicate bookmark is idempotent', () => {
    let state = createInitialDeckState(sampleDeckCards);
    state = applyDeckIntent(state, 'bookmark').state;
    assert.equal(state.snapshot.bookmarks['lease-1'], true);
    const indexBefore = state.snapshot.cardIndex;
    const duplicate = applyDeckIntent(state, 'bookmark');
    assert.equal(duplicate.ok, true);
    assert.equal(duplicate.state.snapshot.cardIndex, indexBefore);
    if (duplicate.ok) {
      assert.equal(duplicate.feedback, 'Duplicate bookmark');
    }
  });

  it('opens evidence without advancing', () => {
    const utilityOnly = createInitialDeckState([sampleDeckCards[2]!]);
    const state = applyDeckIntent(utilityOnly, 'evidence').state;
    assert.equal(state.snapshot.evidenceOpen, true);
    assert.equal(state.snapshot.cardIndex, 0);
    assert.equal(state.undoStack.length, 0);
    assert.match(state.lastFeedback ?? '', /No source excerpt/);
  });

  it('undo restores index, wording, bookmark, and review status', () => {
    let state = createInitialDeckState(sampleDeckCards);
    state = applyDeckIntent(state, 'simplify').state;
    state = applyDeckIntent(state, 'bookmark').state;
    state = applyDeckIntent(state, 'understood').state;
    assert.equal(state.snapshot.cardIndex, 1);
    assert.equal(state.snapshot.understood['lease-1'], true);

    state = applyDeckIntent(state, 'undo').state;
    assert.equal(state.snapshot.cardIndex, 0);
    assert.equal(state.snapshot.understood['lease-1'], undefined);
    assert.equal(state.snapshot.bookmarks['lease-1'], true);
    assert.equal(state.snapshot.explanationLevels['lease-1'], 1);

    state = applyDeckIntent(state, 'undo').state;
    assert.equal(state.snapshot.bookmarks['lease-1'], undefined);
    assert.equal(state.snapshot.explanationLevels['lease-1'], 1);

    state = applyDeckIntent(state, 'undo').state;
    assert.equal(state.snapshot.explanationLevels['lease-1'], undefined);
    assert.equal(state.snapshot.cardIndex, 0);
  });

  it('closing evidence keeps the card, wording, and bookmark', () => {
    let state = createInitialDeckState(sampleDeckCards);
    state = applyDeckIntent(state, 'bookmark').state;
    state = applyDeckIntent(state, 'simplify').state;
    const undoLength = state.undoStack.length;
    state = applyDeckIntent(state, 'evidence').state;
    state = closeEvidence(state);
    assert.equal(state.snapshot.evidenceOpen, false);
    assert.equal(state.snapshot.cardIndex, 0);
    assert.equal(state.snapshot.bookmarks['lease-1'], true);
    assert.equal(state.snapshot.explanationLevels['lease-1'], 1);
    assert.equal(state.snapshot.understood['lease-1'], undefined);
    assert.equal(state.undoStack.length, undoLength);
  });

  it('uses authored wording and leaves facts and warnings in place', () => {
    let state = createInitialDeckState(sampleDeckCards);
    state = applyDeckIntent(state, 'simplify').state;
    state = applyDeckIntent(state, 'simplify').state;
    const card = state.cards[0];
    assert.ok(card);
    assert.equal(isSimplestExplanation(2), true);
    assert.equal(getExplanationText(card, 2), card.simplifyVariants[1]);
    assert.equal(getExplanationText(card, 0), card.explanation);
    assert.ok(card.facts.some((fact) => fact.includes('60 days')));
    assert.equal(card.warnings.length, 1);
    assert.equal(getUpcomingCards(state.cards, state.snapshot).length, 2);
    assert.equal(commitDeckIntent({ ...state, busy: true }, 'simplify').ok, true);
  });
});
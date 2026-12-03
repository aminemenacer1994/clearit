import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { darkColors, lightColors } from '@/theme/colors';
import { deckCardBackground, deckCardSurfaceKind } from '@/theme/cardSurface';
import type { DeckCard } from '@/swipe/types';

const base: DeckCard = {
  id: 'x',
  category: 'Document',
  heading: 'Neutral point',
  explanation: 'Plain explanation.',
  simplifyVariants: ['a', 'b'],
  facts: [],
  evidence: [],
  warnings: [],
};

describe('deckCardSurfaceKind', () => {
  it('marks conflicting warnings as significant', () => {
    const kind = deckCardSurfaceKind({
      ...base,
      warnings: ['Conflicting instructions appear in this record.'],
    });
    assert.equal(kind, 'warning');
  });

  it('flags date-heavy cards for deadline attention', () => {
    const kind = deckCardSurfaceKind({
      ...base,
      category: 'Date',
      heading: 'Renewal date differs',
      explanation: 'Previous: 2026-01-01. Current: 2026-02-01.',
    });
    assert.equal(kind, 'deadline');
  });

  it('uses frosted green for next-step cards', () => {
    const kind = deckCardSurfaceKind({
      ...base,
      category: 'Next check',
      heading: 'What you can check',
      facts: ['Compare the fee on both letters.'],
    });
    assert.equal(kind, 'next');
  });

  it('uses sage for personal impact facts', () => {
    const kind = deckCardSurfaceKind({
      ...base,
      facts: ['Possible impact: Higher monthly cost until you cancel.'],
    });
    assert.equal(kind, 'impact');
  });
});

describe('deckCardBackground', () => {
  it('maps kinds to the green palette in light mode', () => {
    assert.equal(deckCardBackground('impact', lightColors), lightColors.sage);
    assert.equal(deckCardBackground('next', lightColors), lightColors.frostedGreen);
    assert.equal(deckCardBackground('deadline', lightColors), lightColors.warningSurface);
    assert.equal(deckCardBackground('warning', lightColors), lightColors.errorSurface);
  });

  it('maps kinds in dark mode', () => {
    assert.equal(deckCardBackground('impact', darkColors), darkColors.sage);
    assert.equal(deckCardBackground('key', darkColors), darkColors.surface);
  });
});
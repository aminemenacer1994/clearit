import type { DeckCard } from '@/swipe/types';
import type { ThemeColors } from '@/theme/colors';

export type DeckCardSurfaceKind = 'key' | 'impact' | 'next' | 'deadline' | 'warning';

const SIGNIFICANT_WARNING =
  /\b(conflicting|contradict|incomplete|penalty|do not assume|missing receipts|not a legal conclusion|sensitive field)\b/i;

const DEADLINE =
  /\b(\d+\s+days?|deadline|notice period|appeal window|due date|within\s+\d+|quarterly|renewal date)\b/i;

export function deckCardSurfaceKind(card: DeckCard): DeckCardSurfaceKind {
  if (card.warnings.some((line) => SIGNIFICANT_WARNING.test(line))) {
    return 'warning';
  }
  if (needsDeadlineAttention(card)) {
    return 'deadline';
  }
  if (isNextStepCard(card)) {
    return 'next';
  }
  if (isPersonalImpactCard(card)) {
    return 'impact';
  }
  return 'key';
}

export function deckCardBackground(kind: DeckCardSurfaceKind, colors: ThemeColors): string {
  switch (kind) {
    case 'warning':
      return colors.errorSurface;
    case 'deadline':
      return colors.warningSurface;
    case 'next':
      return colors.frostedGreen;
    case 'impact':
      return colors.sage;
    default:
      return colors.mist === colors.background ? colors.surface : colors.mist;
  }
}

function needsDeadlineAttention(card: DeckCard): boolean {
  if (card.category === 'Date' || /\btime period\b/i.test(card.heading)) {
    return true;
  }
  const blob = [card.heading, card.explanation, ...card.facts].join(' ');
  return DEADLINE.test(blob);
}

function isNextStepCard(card: DeckCard): boolean {
  if (/^next check$/i.test(card.category) || /^what you can check$/i.test(card.heading)) {
    return true;
  }
  return card.facts.some((fact) => /^question:/i.test(fact));
}

function isPersonalImpactCard(card: DeckCard): boolean {
  if (card.facts.some((fact) => /^possible impact:/i.test(fact))) {
    return true;
  }
  return /^obligation in the document$/i.test(card.heading);
}
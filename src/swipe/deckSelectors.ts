import type { DeckCard, DeckSnapshot, ExplanationLevel } from '@/swipe/types';

export function getCurrentCard(cards: DeckCard[], snapshot: DeckSnapshot): DeckCard | null {
  if (cards.length === 0 || snapshot.cardIndex >= cards.length) {
    return null;
  }
  return cards[snapshot.cardIndex] ?? null;
}

export function getExplanationLevel(snapshot: DeckSnapshot, cardId: string): ExplanationLevel {
  return snapshot.explanationLevels[cardId] ?? 0;
}

/** Authored strings only. Swipes never request a new explanation. */
export function getExplanationText(card: DeckCard, level: ExplanationLevel): string {
  if (level === 0) {
    return card.explanation;
  }
  if (level === 1) {
    return card.simplifyVariants[0];
  }
  return card.simplifyVariants[1];
}

export function isSimplestExplanation(level: ExplanationLevel): boolean {
  return level >= 2;
}

export function getUpcomingCards(cards: DeckCard[], snapshot: DeckSnapshot, count = 2): DeckCard[] {
  if (snapshot.completed || cards.length === 0) {
    return [];
  }
  return cards.slice(snapshot.cardIndex + 1, snapshot.cardIndex + 1 + count);
}

export function getProgress(cards: DeckCard[], snapshot: DeckSnapshot): { current: number; total: number } {
  const total = cards.length;
  if (total === 0) {
    return { current: 0, total: 0 };
  }
  const current = Math.min(snapshot.cardIndex + 1, total);
  return { current, total };
}

export function formatProgressLabel(cards: DeckCard[], snapshot: DeckSnapshot): string {
  const { current, total } = getProgress(cards, snapshot);
  if (total === 0) {
    return 'No cards';
  }
  if (snapshot.completed) {
    return `Reviewed ${total} of ${total}`;
  }
  return `Card ${current} of ${total}`;
}
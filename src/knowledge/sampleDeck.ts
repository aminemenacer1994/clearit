import { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { DeckCard, DeckSnapshot, ExplanationLevel } from '@/swipe/types';

const SAMPLE_TITLE = 'Sample notices';

function corpus(cards: DeckCard[]): string {
  return cards
    .map((card) => [card.id, card.heading, card.explanation, card.simplifyVariants[0], card.simplifyVariants[1]].join('\n'))
    .join('\n---\n');
}

function asLevel(value: number | undefined): ExplanationLevel {
  return value === 1 || value === 2 ? value : 0;
}

export function snapshotFromProgress(
  progress: {
    cardIndex: number;
    detailsOpen: boolean;
    evidenceOpen: boolean;
    status: string;
    levels: Record<string, 0 | 1 | 2>;
    bookmarks: Record<string, boolean>;
    reviewed: Record<string, boolean>;
  },
  cardCount: number,
): DeckSnapshot {
  const lastIndex = Math.max(cardCount - 1, 0);
  return {
    cardIndex: Math.min(Math.max(progress.cardIndex, 0), lastIndex),
    explanationLevels: progress.levels,
    bookmarks: progress.bookmarks,
    understood: progress.reviewed,
    detailsOpen: progress.detailsOpen,
    evidenceOpen: progress.evidenceOpen,
    completed: progress.status === 'completed',
  };
}

export async function prepareSampleDeck(
  knowledge: PersonalKnowledge,
  cards: DeckCard[],
): Promise<{ documentId: string; snapshot: DeckSnapshot }> {
  const imported = await knowledge.importDocument({
    title: SAMPLE_TITLE,
    extractedText: corpus(cards),
    isSynthetic: true,
    sourceLabel: 'Bundled sample',
    facts: [
      { factType: 'date', valueText: '60 days’ written notice', cardStableKey: 'lease-1' },
      { factType: 'obligation', valueText: 'Notice must be written', cardStableKey: 'lease-1' },
      { factType: 'condition', valueText: 'Email counts only when the lease allows it', cardStableKey: 'lease-1' },
      { factType: 'price', valueText: 'Out-of-network reimbursement is reduced', cardStableKey: 'insurance-1' },
    ],
  });
  if (!imported.duplicate) {
    await knowledge.linkOrganisation('Northwind Lettings', imported.documentId);
  }
  const progress = await knowledge.ensureSession(
    imported.documentId,
    cards.map((card) => ({
      stableKey: card.id,
      category: card.category,
      heading: card.heading,
      explanation: card.explanation,
      simplify1: card.simplifyVariants[0],
      simplify2: card.simplifyVariants[1],
      warnings: card.warnings,
      evidence: card.evidence.map((item) => ({ label: item.label, detail: item.detail })),
    })),
  );
  return {
    documentId: imported.documentId,
    snapshot: snapshotFromProgress(progress, cards.length),
  };
}

export async function persistSampleProgress(
  knowledge: PersonalKnowledge,
  documentId: string,
  snapshot: DeckSnapshot,
  status: 'active' | 'interrupted' | 'completed',
): Promise<void> {
  const levels: Record<string, ExplanationLevel> = {};
  for (const [key, level] of Object.entries(snapshot.explanationLevels)) {
    levels[key] = asLevel(level);
  }
  await knowledge.saveProgress(documentId, {
    cardIndex: snapshot.cardIndex,
    detailsOpen: snapshot.detailsOpen,
    evidenceOpen: snapshot.evidenceOpen,
    status,
    levels,
    bookmarks: snapshot.bookmarks,
    reviewed: snapshot.understood,
  });
}

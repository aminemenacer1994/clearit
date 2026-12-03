import { extractLocalCardSeeds } from '@/knowledge/localExtractor';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { snapshotFromProgress, persistSampleProgress } from '@/knowledge/sampleDeck';
import type { DeckCard, DeckSnapshot } from '@/swipe/types';

export function cardSeedsFromText(extractedText: string) {
  return extractLocalCardSeeds(extractedText).map((card) => ({
    stableKey: card.stableKey,
    category: card.category,
    heading: card.heading,
    explanation: card.explanation,
    simplify1: card.simplify1,
    simplify2: card.simplify2,
    warnings: card.warnings,
    evidence: card.evidence,
    facts: card.facts,
  }));
}

export async function processImportedDocument(
  knowledge: PersonalKnowledge,
  documentId: string,
  extractedText: string,
): Promise<void> {
  const seeds = cardSeedsFromText(extractedText);
  await knowledge.ensureSessionWhenEmpty(
    documentId,
    seeds.map(({ facts: _facts, ...card }) => card),
  );
}

export async function openDocumentDeck(
  knowledge: PersonalKnowledge,
  documentId: string,
): Promise<{ title: string; cards: DeckCard[]; snapshot: DeckSnapshot } | null> {
  const cards = await knowledge.loadDeckCards(documentId);
  if (cards.length === 0) {
    const text = await knowledge.readLatestExtractedText(documentId);
    if (!text) {
      return null;
    }
    await processImportedDocument(knowledge, documentId, text);
  }
  const loaded = await knowledge.loadDeckCards(documentId);
  if (loaded.length === 0) {
    return null;
  }
  const rows = await knowledge.searchLibrary({ query: '' });
  const record = rows.find((row) => row.documentId === documentId);
  const progress = await knowledge.ensureSession(documentId, []);
  return {
    title: record?.title ?? 'Record',
    cards: loaded,
    snapshot: snapshotFromProgress(progress, loaded.length),
  };
}

export async function persistDeckProgress(
  knowledge: PersonalKnowledge,
  documentId: string,
  snapshot: DeckSnapshot,
  status: 'active' | 'interrupted' | 'completed',
): Promise<void> {
  await persistSampleProgress(knowledge, documentId, snapshot, status);
}
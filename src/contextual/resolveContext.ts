import type { DeckCard } from '@/swipe/types';
import { contextualDocumentFixtures } from '@/fixtures/contextualDocuments';
import { sampleDeckCards } from '@/fixtures/deck';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { DocumentContext, GroundedEvidence } from '@/contextual/types';

function evidenceFromCard(card: DeckCard): GroundedEvidence[] {
  return card.evidence.map((item) => ({
    id: item.id,
    label: item.label,
    excerpt: item.detail,
  }));
}

function evidenceFromText(text: string, patterns: { id: string; label: string; needle: RegExp }[]): GroundedEvidence[] {
  const out: GroundedEvidence[] = [];
  for (const pattern of patterns) {
    const match = pattern.needle.exec(text);
    if (match?.[0]) {
      out.push({
        id: pattern.id,
        label: pattern.label,
        excerpt: match[0].trim(),
      });
    }
  }
  return out;
}

export function resolveFixtureContext(fixtureId: string, cardStableKey?: string): DocumentContext | null {
  const fixture = contextualDocumentFixtures.find((item) => item.id === fixtureId);
  if (!fixture) {
    return null;
  }
  const card = cardStableKey ? sampleDeckCards.find((item) => item.id === cardStableKey) : undefined;
  return {
    documentId: fixture.id,
    title: fixture.title,
    text: fixture.text,
    facts: [],
    evidence: card
      ? evidenceFromCard(card)
      : evidenceFromText(fixture.text, [
          { id: 'ev-1', label: 'Opening lines', needle: /^[\s\S]{0,120}/m },
        ]),
    focusHeading: card?.heading,
    focusSummary: card?.explanation,
  };
}

export async function resolveKnowledgeContext(
  knowledge: PersonalKnowledge,
  documentId: string,
  cardStableKey?: string,
): Promise<DocumentContext | null> {
  const rows = await knowledge.searchLibrary({ query: '' });
  const record = rows.find((item) => item.documentId === documentId);
  const text = await knowledge.readLatestExtractedText(documentId);
  if (!text) {
    return null;
  }
  const facts = await knowledge.listFacts(documentId);
  const storedCards = await knowledge.loadDeckCards(documentId);
  const storedCard = cardStableKey ? storedCards.find((item) => item.id === cardStableKey) : undefined;
  const sampleCard = cardStableKey ? sampleDeckCards.find((item) => item.id === cardStableKey) : undefined;
  const card = storedCard ?? sampleCard;
  const evidence = storedCard
    ? storedCard.evidence.map((item) => ({ id: item.id, label: item.label, excerpt: item.detail }))
    : sampleCard
      ? evidenceFromCard(sampleCard)
      : evidenceFromText(text, [{ id: 'snippet', label: 'Document excerpt', needle: /.{0,160}/ }]);
  return {
    documentId,
    title: record?.title ?? 'Record',
    text,
    facts,
    evidence,
    focusHeading: card?.heading,
    focusSummary: card?.explanation,
  };
}

export async function resolveDocumentContext(
  knowledge: PersonalKnowledge | null,
  documentId: string,
  cardStableKey?: string,
): Promise<DocumentContext | null> {
  if (documentId.startsWith('fixture-')) {
    return resolveFixtureContext(documentId, cardStableKey);
  }
  if (!knowledge) {
    return null;
  }
  return resolveKnowledgeContext(knowledge, documentId, cardStableKey);
}
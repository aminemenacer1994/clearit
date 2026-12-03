import { contextualDocumentFixtures } from '@/fixtures/contextualDocuments';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';

export async function prepareContextualFixtures(knowledge: PersonalKnowledge): Promise<void> {
  for (const fixture of contextualDocumentFixtures) {
    await knowledge.importDocument({
      title: fixture.title,
      extractedText: fixture.text,
      isSynthetic: true,
      sourceLabel: `Fixture ${fixture.id}`,
      facts: [],
    });
  }
}
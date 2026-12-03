import type { RecallAnswer, RecallHit } from '@/records/types';

export function excerptAround(text: string, index: number, radius = 80): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

export function composeRecall(hits: RecallHit[]): RecallAnswer {
  if (hits.length === 0) {
    return { kind: 'not-found', text: 'Not found in your records.', hits: [] };
  }
  const text = hits
    .map((hit) => {
      const fact =
        hit.factType && hit.factValue ? ` ${hit.factType}: ${hit.factValue}.` : '';
      return `${hit.title}: "${hit.excerpt}".${fact}`;
    })
    .join('\n');
  return { kind: 'grounded', text, hits };
}

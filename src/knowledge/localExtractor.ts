const CAVEATS = ['only if', 'unless', 'provided that', 'except', 'penalty', 'not valid'] as const;

export type LocalCardSeed = {
  stableKey: string;
  category: string;
  heading: string;
  explanation: string;
  simplify1: string;
  simplify2: string;
  warnings: string[];
  evidence: { label: string; detail: string }[];
  facts: { factType: 'price' | 'date' | 'obligation' | 'condition'; valueText: string; cardStableKey: string }[];
};

type Sentence = { text: string; start: number; end: number };

export function extractLocalCardSeeds(document: string): LocalCardSeed[] {
  const trimmed = document.trim();
  if (trimmed === '') {
    return [];
  }
  const cards: LocalCardSeed[] = [];
  let index = 0;
  for (const sentence of sentences(trimmed)) {
    const facts = sentenceFacts(sentence.text);
    if (facts.extracted.length === 0) {
      continue;
    }
    index += 1;
    const lower = sentence.text.toLowerCase();
    const caveat = hasCaveat(lower);
    const shorter = facts.extracted[0]?.valueText ?? sentence.text;
    const variants =
      caveat || shorter === sentence.text
        ? ([sentence.text, sentence.text] as [string, string])
        : ([sentence.text, shorter] as [string, string]);
    const warnings: string[] = [];
    if (caveat) {
      warnings.push('The condition in the source sentence limits when this applies.');
    }
    if (variants[0] === variants[1]) {
      warnings.push('The simpler wording stays with the source sentence so a condition is not dropped.');
    }
    cards.push({
      stableKey: `local-${index}`,
      category: category(lower),
      heading: heading(facts.types),
      explanation: sentence.text,
      simplify1: variants[0],
      simplify2: variants[1],
      warnings,
      evidence: [{ label: 'Source sentence', detail: sentence.text }],
      facts: facts.extracted.map((fact) => ({ ...fact, cardStableKey: `local-${index}` })),
    });
    if (cards.length >= 40) {
      break;
    }
  }
  if (cards.length === 0) {
    const excerpt = trimmed.length > 320 ? `${trimmed.slice(0, 317)}…` : trimmed;
    return [
      {
        stableKey: 'local-fallback',
        category: 'Document',
        heading: 'Captured text',
        explanation: excerpt,
        simplify1: excerpt,
        simplify2: excerpt,
        warnings: ['No amounts, dates, or obligations were detected automatically. Review the full text.'],
        evidence: [{ label: 'Document excerpt', detail: excerpt }],
        facts: [],
      },
    ];
  }
  return cards;
}

function sentences(document: string): Sentence[] {
  const spans: Sentence[] = [];
  let start = 0;
  for (let index = 0; index < document.length; index += 1) {
    const char = document[index] ?? '';
    const previous = index > 0 ? (document[index - 1] ?? '') : '';
    const next = index + 1 < document.length ? (document[index + 1] ?? '') : '';
    const decimalPoint = char === '.' && /\d/.test(previous) && /\d/.test(next);
    const boundary = char === '\n' || char === '!' || char === '?' || (char === '.' && !decimalPoint);
    if (!boundary && index !== document.length - 1) {
      continue;
    }
    const raw = document.slice(start, index + 1);
    const leading = raw.length - raw.trimStart().length;
    const core = raw.trim();
    if (core !== '') {
      const coreStart = start + leading;
      spans.push({ text: core, start: coreStart, end: coreStart + core.length });
    }
    start = index + 1;
  }
  return spans;
}

function sentenceFacts(sentence: string): {
  types: ('price' | 'date' | 'obligation' | 'condition' | 'option')[];
  extracted: Omit<LocalCardSeed['facts'][number], 'cardStableKey'>[];
} {
  const extracted: Omit<LocalCardSeed['facts'][number], 'cardStableKey'>[] = [];
  const types: ('price' | 'date' | 'obligation' | 'condition' | 'option')[] = [];
  const lower = sentence.toLowerCase();

  const money =
    /(?:GBP|USD|EUR|£|\$|€)\s*\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s*(?:GBP|USD|EUR)/iu.exec(sentence);
  if (money?.[0]) {
    types.push('price');
    extracted.push({ factType: 'price', valueText: money[0] });
  }

  const date =
    /\d+\s+days?\b|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}/iu.exec(
      sentence,
    );
  if (date?.[0]) {
    types.push('date');
    extracted.push({ factType: 'date', valueText: date[0] });
  }

  if (/\b(shall|must|required)\b/iu.test(sentence)) {
    types.push('obligation');
    extracted.push({ factType: 'obligation', valueText: sentence });
  }

  if (hasCaveat(lower)) {
    types.push('condition');
    extracted.push({ factType: 'condition', valueText: sentence });
  }

  if (/\bmay\b|can appeal|you can/iu.test(sentence) && !hasCaveat(lower)) {
    types.push('option');
    extracted.push({ factType: 'condition', valueText: sentence });
  }

  return { types, extracted };
}

function heading(types: ('price' | 'date' | 'obligation' | 'condition' | 'option')[]): string {
  for (const type of ['condition', 'obligation', 'price', 'date', 'option'] as const) {
    if (types.includes(type)) {
      return {
        condition: 'Condition in the document',
        obligation: 'Obligation in the document',
        price: 'Amount in the document',
        date: 'Time period in the document',
        option: 'Option in the document',
      }[type];
    }
  }
  return 'Statement in the document';
}

function category(lower: string): string {
  if (/(rent|landlord|lease)/.test(lower)) {
    return 'Housing';
  }
  if (/(insur|claim)/.test(lower)) {
    return 'Insurance';
  }
  if (/tax/.test(lower)) {
    return 'Tax';
  }
  if (/(meter|utility|bill)/.test(lower)) {
    return 'Utilities';
  }
  return 'Document';
}

function hasCaveat(lower: string): boolean {
  return CAVEATS.some((caveat) => lower.includes(caveat));
}
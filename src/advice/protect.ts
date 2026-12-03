import { ADVICE_BOUNDARY } from '@/advice/boundary';
import type { ClauseFinding, ClauseKind, ProtectAnalysis } from '@/advice/types';
import type { DocumentContext } from '@/contextual/types';

const DETECTORS: { kind: ClauseKind; heading: string; pattern: RegExp }[] = [
  { kind: 'renewal', heading: 'Renewal', pattern: /renew|auto-renew|rolls over/i },
  { kind: 'cancellation', heading: 'Cancellation', pattern: /cancel|days' notice|days’ notice|notice period/i },
  {
    kind: 'penalty',
    heading: 'Penalty or charge',
    pattern: /penalty|late fee|early termination fee|cancellation fee|liquidated damages|non-refundable/i,
  },
  {
    kind: 'data-permission',
    heading: 'Data permission',
    pattern: /personal data|share your|consent to|for marketing|third part(?:y|ies)/i,
  },
  {
    kind: 'payment',
    heading: 'Payment obligation',
    pattern: /(?:£|\$|€)\s*\d|\bper month\b|direct debit|amount due|payment is|payment amount|\bprice\b/i,
  },
  {
    kind: 'unusual',
    heading: 'Unusual condition',
    pattern: /sole discretion|irrevocable|indemnif|binding arbitration|class action|as-is|waive your/i,
  },
];

const MEANING: Record<ClauseKind, string> = {
  renewal:
    'The wording describes what happens at the end of the current period. Anything not written in the excerpt is unknown.',
  cancellation:
    'The wording describes notice or cancellation. It does not establish any cancellation route beyond the words in the excerpt.',
  penalty:
    'The wording mentions a penalty or a related charge. Only the amount and trigger written in the excerpt are known.',
  'data-permission':
    'The wording mentions use or sharing of information. Who is covered, and any limit, is only what the excerpt says.',
  payment: 'The wording describes a payment or a price. Missing figures stay missing.',
  unusual:
    'The wording includes a condition that is easy to overlook. It is flagged for reading, not approved or rejected.',
};

const QUESTIONS: Record<ClauseKind, string[]> = {
  renewal: [
    'On what date does the text say renewal happens, and does it say renewal happens unless you act?',
    'What period and price does the text attach to the next term?',
  ],
  cancellation: [
    'What notice does the text ask for, and from which date?',
    'Where does the text say a cancellation has to be sent?',
  ],
  penalty: [
    'What amount does the text state, and what event does it tie the charge to?',
    'Does another part of the same document describe this charge differently?',
  ],
  'data-permission': [
    'What information does the text say can be used or shared, and with whom?',
    'Does the text describe a way to refuse that use?',
  ],
  payment: [
    'What amount, currency, and due date does the text actually state?',
    'Is any figure described as estimated, introductory, or missing?',
  ],
  unusual: [
    'What condition does this sentence impose, in the words on the page?',
    'Which other clauses need to be read beside it?',
  ],
};

const IMPACT =
  'If this wording applies to your situation, it can change the time, money, or information involved. Check it against the full document. A qualified person is the right source for a professional view.';

function clip(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 280) {
    return trimmed;
  }
  return `${trimmed.slice(0, 279).trim()}…`;
}

export function isIncompleteContract(text: string): boolean {
  if (text.trim().length < 40) {
    return true;
  }
  return /incomplete copy|not attached|not included in this copy|remainder of the clauses|details to follow|\[insert|\[blank\]/i.test(
    text,
  );
}

export function findContradictions(text: string): string[] {
  const found: string[] = [];
  const notices = text.match(/\d+\s+days?'?\s+notice/gi) ?? [];
  const days = [...new Set(notices.map((item) => /^(\d+)/.exec(item)?.[1]).filter((item): item is string => !!item))];
  if (days.length > 1) {
    found.push(
      `The text states more than one notice period (${days.join(' and ')} days). ClearIt does not decide which one applies.`,
    );
  }
  if (/auto-?renew|\brenews\b|\bwill renew\b/i.test(text) && /does not (?:auto-?)?renew|will not renew|no renewal/i.test(text)) {
    found.push('The text both describes renewal and says there is no renewal. ClearIt does not resolve that conflict.');
  }
  if (
    /no (?:penalty|fee|charge)/i.test(text) &&
    /penalty|early termination fee|cancellation fee|liquidated damages/i.test(text)
  ) {
    found.push(
      'The text mentions a penalty or leaving fee and also says there is no penalty. ClearIt does not decide which line controls.',
    );
  }
  if (
    /non-?cancellable|cannot cancel|may not cancel/i.test(text) &&
    /you may cancel|can cancel|cancellation requires|you can cancel/i.test(text)
  ) {
    found.push(
      'The text includes a cancellation step and also says cancellation is unavailable. ClearIt does not choose between them.',
    );
  }
  return found;
}

function lineIncomplete(line: string, contractIncomplete: boolean): boolean {
  if (contractIncomplete) {
    return true;
  }
  return /not stated|not attached|not included|to be confirmed|unknown|not shown/i.test(line);
}

function contradicts(kind: ClauseKind, contradictions: string[]): boolean {
  return contradictions.some((item) => {
    if (kind === 'cancellation') {
      return /notice|cancel/i.test(item);
    }
    if (kind === 'penalty') {
      return /penalty|fee/i.test(item);
    }
    if (kind === 'renewal') {
      return /renew/i.test(item);
    }
    return false;
  });
}

function meaningFor(kind: ClauseKind, excerpt: string): string {
  if (/not attached|not included|not stated|to be confirmed|unknown/i.test(excerpt)) {
    return 'This line points at something that is not fully written in the copy. The missing wording is unknown.';
  }
  return MEANING[kind];
}

function questionsFor(kind: ClauseKind, incomplete: boolean, contradictory: boolean): string[] {
  const questions = [...QUESTIONS[kind]];
  if (incomplete) {
    questions.unshift('Which document contains the missing wording?');
  }
  if (contradictory) {
    questions.unshift('Which of the conflicting instructions applies? The text does not say.');
  }
  return questions;
}

export function identifyClauses(context: DocumentContext): ProtectAnalysis {
  const text = context.text;
  const incompleteContract = isIncompleteContract(text);
  const contradictions = findContradictions(text);
  const findings: ClauseFinding[] = [];

  for (const line of text.split('\n')) {
    const excerpt = clip(line);
    if (!excerpt) {
      continue;
    }
    const penalty = DETECTORS.find((item) => item.kind === 'penalty')?.pattern.test(excerpt) ?? false;
    for (const detector of DETECTORS) {
      if (detector.kind === 'payment' && penalty) {
        continue;
      }
      if (!detector.pattern.test(excerpt)) {
        continue;
      }
      const incomplete = lineIncomplete(excerpt, incompleteContract);
      const contradictory = contradicts(detector.kind, contradictions);
      findings.push({
        id: `${detector.kind}-${findings.length}`,
        kind: detector.kind,
        heading: detector.heading,
        excerpt,
        meaning: meaningFor(detector.kind, excerpt),
        personalImpact: incomplete
          ? 'The practical effect is unknown while the wording is missing from this copy.'
          : IMPACT,
        questions: questionsFor(detector.kind, incomplete, contradictory),
        incomplete,
        contradictory,
      });
    }
  }

  return {
    findings: findings.slice(0, 16),
    incompleteContract,
    contradictions,
    boundary: ADVICE_BOUNDARY,
  };
}

export function protectSummary(analysis: ProtectAnalysis): string {
  const lines = [
    analysis.incompleteContract
      ? 'This copy looks incomplete. Missing clauses are not filled in.'
      : 'Clauses spotted in this record:',
    ...analysis.findings.map(
      (finding) =>
        `${finding.heading}: ${finding.meaning} Impact: ${finding.personalImpact} Questions: ${finding.questions.join(' ')}`,
    ),
    ...analysis.contradictions,
    analysis.boundary,
  ];
  return lines.join('\n');
}

export function generatedProtectText(analysis: ProtectAnalysis): string {
  return [
    analysis.boundary,
    ...analysis.contradictions,
    ...analysis.findings.flatMap((finding) => [finding.meaning, finding.personalImpact, ...finding.questions]),
  ].join('\n');
}

import type { DeckCard } from '@/swipe/types';

const DEADLINE_PATTERN =
  /\b(deadline|due date|due by|before|within \d+\s*days?|notice period|reply by|respond by|by \d{1,2}\b|expires?|expiry)\b/i;

const MISSING_PATTERN = /\b(missing|not stated|unclear|unknown|not provided|unspecified|incomplete)\b/i;

export type ReviewMatters = {
  body: string;
  hasDeadline: boolean;
};

/** Plain-language summary after every point has been seen. */
export function buildWhatThisMeans(): string {
  return (
    'You have seen every point. Seeing a point means you read it. It does not mean you agree, and it does not mark the document finished.'
  );
}

/** Summary when opening a saved record outside the read deck. */
export function buildRecordWhatThisMeans(reviewStatus: 'unreviewed' | 'reviewed' | 'mixed' | 'none'): string {
  if (reviewStatus === 'reviewed') {
    return 'You have reviewed the points on this device. Reviewed means you have seen them — it is not a conclusion and it does not finish the document.';
  }
  if (reviewStatus === 'mixed') {
    return 'You have started reading points but not finished every one. You can pick up where you left off.';
  }
  return 'This copy is saved on this device. Reading the points does not finish the document — you choose when it is done.';
}

export function buildWhatMatters(cards: DeckCard[], bookmarks: Record<string, boolean>): ReviewMatters {
  const lines: string[] = [];

  const obligationWarnings = cards.flatMap((card) =>
    card.warnings.filter((warning) => DEADLINE_PATTERN.test(warning)),
  );
  const deadlineHeadings = cards
    .filter((card) => DEADLINE_PATTERN.test(`${card.heading} ${card.explanation}`))
    .map((card) => card.heading.trim())
    .filter(Boolean);

  const deadlineNotes = [...new Set([...obligationWarnings, ...deadlineHeadings])];
  if (deadlineNotes.length > 0) {
    const lead =
      deadlineNotes.length === 1
        ? 'One date or deadline stands out:'
        : `${deadlineNotes.length} dates or deadlines stand out:`;
    lines.push(`${lead} ${deadlineNotes.slice(0, 3).join(' · ')}${deadlineNotes.length > 3 ? ' · …' : ''}`);
  }

  const saved = Object.values(bookmarks).filter(Boolean).length;
  const savedLine =
    saved === 0
      ? 'You did not save any points.'
      : saved === 1
        ? 'You saved 1 point to revisit.'
        : `You saved ${saved} points to revisit.`;
  lines.push(savedLine);

  const flagged = cards.reduce((count, card) => count + card.warnings.length, 0);
  const flaggedLine =
    flagged === 0
      ? 'Nothing on these points was flagged.'
      : flagged === 1
        ? '1 point has something to double-check.'
        : `${flagged} points have something to double-check.`;
  lines.push(flaggedLine);

  return {
    body: lines.join(' '),
    hasDeadline: deadlineNotes.length > 0,
  };
}

/** Wording that signals the document alone is not enough to decide. */
export function identifyMissingInformation(cards: DeckCard[], extraText?: string): string[] {
  const hits: string[] = [];
  const blobExtras = extraText?.trim() ?? '';

  if (blobExtras && MISSING_PATTERN.test(blobExtras)) {
    hits.push('The text you added mentions something missing or unclear.');
  }

  for (const card of cards) {
    const blob = [card.heading, card.explanation, ...card.facts, ...card.warnings].join(' ');
    if (!MISSING_PATTERN.test(blob)) {
      continue;
    }
    const label = card.heading.trim() || card.category;
    if (label && !hits.includes(label)) {
      hits.push(label);
    }
    if (hits.length >= 4) {
      break;
    }
  }

  return hits;
}

export function textMentionsDeadline(blob: string): boolean {
  return DEADLINE_PATTERN.test(blob);
}
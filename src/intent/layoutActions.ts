import type { IntentActionSpec, UserIntentionId } from '@/intent/types';
import { textMentionsDeadline } from '@/intent/reviewSummary';

export type ContextualActionSource = 'user' | 'suggested';

export type RankedContextualAction = IntentActionSpec & {
  source: ContextualActionSource;
  /** A genuine deadline or obligation makes some follow-ups time-sensitive. */
  timeSensitive?: boolean;
};

export type ContextualActionLayout = {
  primary: RankedContextualAction | null;
  secondary: RankedContextualAction[];
  more: RankedContextualAction[];
  showNoneNeeded: boolean;
};

const DECK_ONLY_WHILE_READING = new Set(['explain', 'simplify', 'evidence']);

function rankScore(
  action: IntentActionSpec,
  source: ContextualActionSource,
  blob: string,
  userIntention: UserIntentionId | null,
): number {
  let score = source === 'user' ? 40 : 20;
  const deadline = textMentionsDeadline(blob);

  if (deadline) {
    if (action.id === 'reply') {
      score += 100;
    }
    if (action.id === 'reminder') {
      score += 70;
    }
    if (action.id === 'protect') {
      score += 30;
    }
  }

  if (userIntention === 'exit' && (action.id === 'protect' || action.id === 'truecost')) {
    score += 25;
  }
  if (userIntention === 'worth' && (action.id === 'truecost' || action.id === 'decision')) {
    score += 25;
  }
  if (userIntention === 'unstuck' && (action.id === 'forms' || action.id === 'ask')) {
    score += 25;
  }
  if (userIntention === 'next' && (action.id === 'reply' || action.id === 'reminder')) {
    score += 25;
  }

  if (action.kind === 'deck') {
    score -= 15;
  }
  if (action.id === 'daily-clear' || action.id === 'recall') {
    score -= 10;
  }

  return score;
}

function toRanked(
  actions: IntentActionSpec[],
  source: ContextualActionSource,
  blob: string,
  userIntention: UserIntentionId | null,
): RankedContextualAction[] {
  const deadline = textMentionsDeadline(blob);
  return actions
    .map((action) => ({
      ...action,
      source,
      timeSensitive: deadline && (action.id === 'reply' || action.id === 'reminder'),
    }))
    .sort((a, b) => rankScore(b, b.source, blob, userIntention) - rankScore(a, a.source, blob, userIntention));
}

export function layoutContextualActions(input: {
  forUser: IntentActionSpec[];
  suggested: IntentActionSpec[];
  userIntention: UserIntentionId | null;
  blob: string;
  phase?: 'reading' | 'complete';
}): ContextualActionLayout {
  const phase = input.phase ?? 'complete';
  const filterDeckOnly = (action: IntentActionSpec) =>
    phase === 'complete' ? !DECK_ONLY_WHILE_READING.has(action.id) : true;

  const user = toRanked(input.forUser.filter(filterDeckOnly), 'user', input.blob, input.userIntention);
  const suggested = toRanked(input.suggested.filter(filterDeckOnly), 'suggested', input.blob, input.userIntention);

  const merged: RankedContextualAction[] = [];
  const seen = new Set<string>();
  for (const action of [...user, ...suggested]) {
    if (seen.has(action.id)) {
      continue;
    }
    seen.add(action.id);
    merged.push(action);
  }

  merged.sort((a, b) => rankScore(b, b.source, input.blob, input.userIntention) - rankScore(a, a.source, input.blob, input.userIntention));

  const primary = merged[0] ?? null;
  const rest = merged.slice(1);
  const secondary = rest.slice(0, 3);
  const more = rest.slice(3);

  return {
    primary,
    secondary,
    more,
    showNoneNeeded: merged.length === 0,
  };
}
import { parseUserIntentionId } from '@/intent/parse';
import type { IntentActionId, IntentActionSpec, UserIntentionId } from '@/intent/types';

export const USER_INTENTIONS: {
  id: UserIntentionId;
  question: string;
  shortLabel: string;
  homeSubtitle: string;
}[] = [
  { id: 'exit', question: 'Can I get out?', shortLabel: 'Get out', homeSubtitle: 'Find your options.' },
  { id: 'worth', question: 'Is this worth my effort?', shortLabel: 'Worth the effort', homeSubtitle: 'Weigh up the effort.' },
  { id: 'unstuck', question: "I'm stuck.", shortLabel: 'Get unstuck', homeSubtitle: 'Get things moving.' },
  { id: 'next', question: 'What do I do now?', shortLabel: 'Next steps', homeSubtitle: 'Find your next step.' },
];

const CAPTURE_FRAMING: Record<UserIntentionId, string> = {
  exit: 'Add the letter, contract, or notice you want to leave or cancel.',
  worth: 'Add the offer, bill, or message you are weighing up.',
  unstuck: 'Add whatever is blocking you — a letter, email, or form.',
  next: 'Add the update or deadline you need to respond to.',
};

export function captureFramingForIntention(raw: string | string[] | undefined): string | null {
  const id = parseUserIntentionId(raw);
  if (!id) {
    return null;
  }
  return CAPTURE_FRAMING[id];
}

export function intentionQuestion(id: UserIntentionId): string {
  return USER_INTENTIONS.find((item) => item.id === id)?.question ?? id;
}

export const INTENT_ACTION_CATALOG: IntentActionSpec[] = [
  {
    id: 'protect',
    intention: 'exit',
    label: 'Check the terms',
    hint: 'Renewal, cancellation, and penalties',
    kind: 'contextual-tool',
    feature: 'protect',
  },
  {
    id: 'ask',
    intention: 'exit',
    label: 'Ask about this',
    hint: 'Questions this document can answer',
    kind: 'contextual-tool',
    feature: 'ask',
  },
  {
    id: 'truecost',
    intention: 'exit',
    label: 'See the cost',
    hint: 'Amounts this document commits you to',
    kind: 'contextual-tool',
    feature: 'truecost',
  },
  {
    id: 'evidence',
    intention: 'exit',
    label: 'See source evidence',
    hint: 'Swipe down on a point, or open evidence from the deck',
    kind: 'deck',
  },
  {
    id: 'truecost',
    intention: 'worth',
    label: 'See the cost',
    hint: 'Amounts this document commits you to',
    kind: 'contextual-tool',
    feature: 'truecost',
  },
  {
    id: 'decision',
    intention: 'worth',
    label: 'Compare options',
    hint: 'Confirmed terms side by side',
    kind: 'contextual-tool',
    feature: 'decision',
  },
  {
    id: 'crosscheck',
    intention: 'worth',
    label: 'Compare documents',
    hint: 'Side-by-side check against another document on this device',
    kind: 'contextual-tool',
    feature: 'crosscheck',
    pathname: '/tools/crosscheck',
  },
  {
    id: 'explain',
    intention: 'unstuck',
    label: 'Keep reading points',
    hint: 'Explain each point in plain language',
    kind: 'deck',
  },
  {
    id: 'simplify',
    intention: 'unstuck',
    label: 'Simplify wording',
    hint: 'Swipe left on a point for a shorter version',
    kind: 'deck',
  },
  {
    id: 'forms',
    intention: 'unstuck',
    label: 'Work through a form',
    hint: 'Fields and anything still missing',
    kind: 'contextual-tool',
    feature: 'forms',
  },
  {
    id: 'ask',
    intention: 'unstuck',
    label: 'Ask about this',
    hint: 'Questions this document can answer',
    kind: 'contextual-tool',
    feature: 'ask',
  },
  {
    id: 'recall',
    intention: 'unstuck',
    label: 'Search what you saved',
    hint: 'Recall facts and wording from your library',
    kind: 'route',
    pathname: '/recall',
  },
  {
    id: 'reply',
    intention: 'next',
    label: 'Write a reply',
    hint: 'Draft a response from this document',
    kind: 'contextual-tool',
    feature: 'reply',
  },
  {
    id: 'reminder',
    intention: 'next',
    label: 'Set a reminder',
    hint: 'Saved on this device and shown in Daily Clear',
    kind: 'route',
    pathname: '/library',
  },
  {
    id: 'case',
    intention: 'next',
    label: 'Open a case',
    hint: 'Track an ongoing issue across documents',
    kind: 'route',
    pathname: '/cases',
  },
  {
    id: 'daily-clear',
    intention: 'next',
    label: 'Daily Clear',
    hint: 'What still needs you today',
    kind: 'route',
    pathname: '/daily-clear',
  },
];

const contextualRoutes = {
  reply: '/tools/reply',
  ask: '/tools/ask',
  truecost: '/tools/truecost',
  protect: '/tools/protect',
  forms: '/tools/forms',
  decision: '/tools/decision',
} as const;

export function routeForAction(action: IntentActionSpec, documentId?: string | null): string | null {
  if (action.kind === 'deck') {
    return null;
  }
  if (action.pathname) {
    return action.pathname;
  }
  if (action.feature && action.feature in contextualRoutes) {
    return contextualRoutes[action.feature as keyof typeof contextualRoutes];
  }
  return null;
}

export function actionsForIntention(intention: UserIntentionId): IntentActionSpec[] {
  const seen = new Set<IntentActionId>();
  return INTENT_ACTION_CATALOG.filter((action) => {
    if (action.intention !== intention || seen.has(action.id)) {
      return false;
    }
    seen.add(action.id);
    return true;
  });
}
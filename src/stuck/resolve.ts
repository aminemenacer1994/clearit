import { matchingFeatureKeys } from '@/intent/toolPatterns';
import type { StuckBarrierId, StuckContext, StuckRecoveryAction } from '@/stuck/types';

function toolRoute(
  feature: 'ask' | 'reply' | 'forms',
  documentId: string | null | undefined,
  cardId?: string | null,
): StuckRecoveryAction {
  const params: Record<string, string> = {};
  if (documentId) {
    params.documentId = documentId;
  }
  if (cardId?.trim()) {
    params.cardId = cardId.trim();
  }
  const paths = { ask: '/tools/ask', reply: '/tools/reply', forms: '/tools/forms' } as const;
  return {
    id: `route-${feature}`,
    label:
      feature === 'ask'
        ? 'Ask a focused question'
        : feature === 'reply'
          ? 'Open an editable reply draft'
          : 'Open the form field guide',
    hint:
      feature === 'ask'
        ? 'Suggested questions from gaps in this record only'
        : feature === 'reply'
          ? 'Draft wording you can edit — nothing is sent for you'
          : 'Field labels and what is still missing',
    kind: 'route',
    pathname: paths[feature],
    params: Object.keys(params).length ? params : undefined,
  };
}

function deckAction(
  id: string,
  label: string,
  hint: string,
  deckIntent: StuckRecoveryAction['deckIntent'],
  alternateApproach = false,
): StuckRecoveryAction {
  return { id, label, hint, kind: 'deck-intent', deckIntent, alternateApproach };
}

function resumeTask(ctx: StuckContext): StuckRecoveryAction {
  return {
    id: 'resume',
    label: 'Back to what I was doing',
    hint: 'Closes help without changing your place in the deck or form',
    kind: 'resume',
  };
}

export function resolveStuckRecoveries(barrier: StuckBarrierId, ctx: StuckContext): StuckRecoveryAction[] {
  const documentId = ctx.documentId ?? null;
  const cardId = ctx.cardId ?? null;
  const level = ctx.explanationLevel ?? 0;
  const features = ctx.textHint ? matchingFeatureKeys(ctx.textHint) : [];
  const onDeck = ctx.surface === 'deck' || ctx.surface === 'deck-summary';
  const simplest = level >= 2;

  if (barrier === 'technical') {
    const items: StuckRecoveryAction[] = [];
    if (ctx.surface === 'error' || ctx.errorKind) {
      items.push({
        id: 'retry',
        label: 'Try again',
        hint: 'Runs the same action on this device — no account is involved',
        kind: 'retry',
      });
    }
    if (documentId) {
      items.push({
        id: 'route-library',
        label: 'Open library',
        hint: 'Pick another saved record',
        kind: 'route',
        pathname: '/library',
      });
    } else {
      items.push({
        id: 'route-home',
        label: 'Back to Home',
        hint: 'Start capture or pick an intention from Home',
        kind: 'route',
        pathname: '/',
      });
    }
    items.push(resumeTask(ctx));
    return items;
  }

  if (barrier === 'understand') {
    const items: StuckRecoveryAction[] = [];
    if (onDeck && !simplest) {
      items.push(
        deckAction('simplify', 'Try simpler wording', 'Uses the shorter version already written for this point', 'simplify'),
      );
    }
    if (onDeck && simplest) {
      items.push(
        deckAction(
          'details',
          'See facts and warnings',
          'A different angle than another paraphrase — conditions stay intact',
          'details',
          true,
        ),
        deckAction('evidence', 'See source lines', 'Exact excerpts this point was built from', 'evidence', true),
      );
    }
    if (documentId && (!onDeck || simplest)) {
      if (!onDeck) {
        items.push({
          id: 'route-read',
          label: 'Read point by point',
          hint: 'Swipe left to simplify, down for source lines',
          kind: 'route',
          pathname: `/record/${documentId}`,
        });
      }
      items.push(toolRoute('ask', documentId, cardId));
    }
    if (items.length === 0) {
      items.push({
        id: 'route-deck-example',
        label: 'Try the interactive example',
        hint: 'Practice swipes on a sample letter',
        kind: 'route',
        pathname: '/deck',
      });
    }
    items.push(resumeTask(ctx));
    return dedupe(items);
  }

  if (barrier === 'missing-info') {
    const items: StuckRecoveryAction[] = [];
    if (documentId) {
      items.push(toolRoute('forms', documentId, cardId));
      items.push(toolRoute('ask', documentId, cardId));
    }
    if (!documentId) {
      items.push({
        id: 'route-capture',
        label: 'Add the letter or form',
        hint: 'Capture first — ClearIt will not invent answers',
        kind: 'route',
        pathname: '/capture',
        params: { intent: 'unstuck' },
      });
      items.push({
        id: 'route-recall',
        label: 'Search what you saved',
        hint: 'Recall facts already on this device',
        kind: 'route',
        pathname: '/recall',
      });
    }
    items.push(resumeTask(ctx));
    return dedupe(items);
  }

  if (barrier === 'what-to-say') {
    const items: StuckRecoveryAction[] = [];
    if (documentId && (features.includes('reply') || ctx.surface === 'forms' || ctx.surface === 'journey-summary')) {
      items.push(toolRoute('reply', documentId, cardId));
    } else if (documentId) {
      items.push(toolRoute('reply', documentId, cardId));
      items.push(toolRoute('ask', documentId, cardId));
    } else {
      items.push({
        id: 'route-capture',
        label: 'Add what you need to respond to',
        hint: 'Reply drafts need a saved record',
        kind: 'route',
        pathname: '/capture',
        params: { intent: 'next' },
      });
    }
    items.push(resumeTask(ctx));
    return dedupe(items);
  }

  // where-to-start
  const items: StuckRecoveryAction[] = [];
  if (onDeck && ctx.surface === 'deck') {
    items.push(
      deckAction('understood', 'Continue to the next point', 'Keeps your place in the deck', 'understood'),
      deckAction('simplify', 'Simplify this point first', 'Shorter wording before you move on', 'simplify'),
    );
  } else if (documentId) {
    items.push({
      id: 'route-read',
      label: 'Start reading points',
      hint: 'One card at a time with your progress saved',
      kind: 'route',
      pathname: `/record/${documentId}`,
    });
    if (features.includes('forms')) {
      items.push(toolRoute('forms', documentId, cardId));
    }
    items.push({
      id: 'route-unstuck-journey',
      label: 'See tools for this record',
      hint: 'Explain, simplify, forms, and ask — matched to wording',
      kind: 'route',
      pathname: '/journeys/unstuck',
      params: { documentId },
    });
  } else {
    items.push({
      id: 'route-capture-unstuck',
      label: 'Capture what is blocking you',
      hint: 'Letter, email, or form — intention stays on getting unstuck',
      kind: 'route',
      pathname: '/capture',
      params: { intent: 'unstuck' },
    });
    items.push({
      id: 'route-deck-example',
      label: 'Practice on the example',
      hint: 'Learn the swipe deck before your own document',
      kind: 'route',
      pathname: '/deck',
    });
  }
  items.push(resumeTask(ctx));
  return dedupe(items);
}

function dedupe(actions: StuckRecoveryAction[]): StuckRecoveryAction[] {
  const seen = new Set<string>();
  return actions.filter((action) => {
    if (seen.has(action.id)) {
      return false;
    }
    seen.add(action.id);
    return true;
  });
}

export function suggestBarrierForSurface(ctx: StuckContext): StuckBarrierId | null {
  if (ctx.surface === 'error' || ctx.errorKind) {
    return 'technical';
  }
  return null;
}
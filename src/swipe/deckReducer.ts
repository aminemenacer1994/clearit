import type { DeckActionResult, DeckCard, DeckSnapshot, DeckState, SwipeIntent } from '@/swipe/types';

function cloneSnapshot(snapshot: DeckSnapshot): DeckSnapshot {
  return {
    ...snapshot,
    explanationLevels: { ...snapshot.explanationLevels },
    bookmarks: { ...snapshot.bookmarks },
    understood: { ...snapshot.understood },
  };
}

export function createInitialDeckState(cards: DeckCard[]): DeckState {
  return {
    cards,
    snapshot: {
      cardIndex: 0,
      explanationLevels: {},
      bookmarks: {},
      understood: {},
      detailsOpen: false,
      evidenceOpen: false,
      completed: false,
    },
    undoStack: [],
    busy: false,
    gesturesEnabled: true,
  };
}

function pushUndo(state: DeckState): DeckSnapshot[] {
  const next = [...state.undoStack, cloneSnapshot(state.snapshot)];
  if (next.length > 24) {
    next.shift();
  }
  return next;
}

function currentCard(state: DeckState): DeckCard | null {
  if (state.cards.length === 0) {
    return null;
  }
  return state.cards[state.snapshot.cardIndex] ?? null;
}

export function setDeckBusy(state: DeckState, busy: boolean): DeckState {
  return { ...state, busy };
}

export function setGesturesEnabled(state: DeckState, enabled: boolean): DeckState {
  return { ...state, gesturesEnabled: enabled };
}

export function restoreDeckSession(state: DeckState, snapshot: DeckSnapshot): DeckState {
  return {
    ...state,
    snapshot: cloneSnapshot(snapshot),
    busy: false,
    lastFeedback: undefined,
  };
}

export function applyDeckIntent(state: DeckState, intent: SwipeIntent): DeckActionResult {
  if (state.busy) {
    return { ok: false, state, reason: 'Animation in progress' };
  }
  if (!state.gesturesEnabled) {
    return { ok: false, state, reason: 'Gestures paused' };
  }
  if (state.cards.length === 0) {
    return { ok: false, state, reason: 'Empty deck' };
  }

  const card = currentCard(state);
  if (!card && intent !== 'undo') {
    return { ok: false, state, reason: 'No current card' };
  }

  if (state.snapshot.completed && intent !== 'undo') {
    return { ok: false, state, reason: 'Deck complete' };
  }

  switch (intent) {
    case 'simplify':
      return applySimplify(state, card!);
    case 'understood':
      return applyUnderstood(state, card!);
    case 'bookmark':
      return applyBookmark(state, card!);
    case 'evidence':
      return applyEvidence(state, card!);
    case 'details':
      return applyDetails(state);
    case 'undo':
      return applyUndo(state);
    default:
      return { ok: false, state, reason: 'Unknown intent' };
  }
}

function applySimplify(state: DeckState, card: DeckCard): DeckActionResult {
  const level = state.snapshot.explanationLevels[card.id] ?? 0;
  if (level >= 2) {
    return {
      ok: true,
      state: { ...state, lastFeedback: 'Already at the simplest wording for this point.' },
      feedback: 'Already simplified',
    };
  }
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.explanationLevels[card.id] = (level + 1) as 1 | 2;
  snapshot.detailsOpen = false;
  return {
    ok: true,
    state: {
      ...state,
      undoStack: pushUndo(state),
      snapshot,
      lastFeedback: undefined,
    },
  };
}

function applyUnderstood(state: DeckState, card: DeckCard): DeckActionResult {
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.understood[card.id] = true;
  snapshot.detailsOpen = false;
  snapshot.evidenceOpen = false;

  const isLast = state.snapshot.cardIndex >= state.cards.length - 1;
  if (isLast) {
    snapshot.completed = true;
    return {
      ok: true,
      state: {
        ...state,
        undoStack: pushUndo(state),
        snapshot,
        lastFeedback: undefined,
      },
      feedback: 'Deck complete',
    };
  }

  snapshot.cardIndex += 1;
  return {
    ok: true,
    state: {
      ...state,
      undoStack: pushUndo(state),
      snapshot,
      lastFeedback: undefined,
    },
  };
}

function applyBookmark(state: DeckState, card: DeckCard): DeckActionResult {
  const already = state.snapshot.bookmarks[card.id] === true;
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.bookmarks[card.id] = true;
  return {
    ok: true,
    state: {
      ...state,
      undoStack: already ? state.undoStack : pushUndo(state),
      snapshot,
      lastFeedback: already ? 'Already bookmarked.' : undefined,
    },
    feedback: already ? 'Duplicate bookmark' : 'Bookmarked',
  };
}

function applyEvidence(state: DeckState, card: DeckCard): DeckActionResult {
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.evidenceOpen = true;
  const missing = card.evidence.length === 0;
  return {
    ok: true,
    state: {
      ...state,
      snapshot,
      lastFeedback: missing ? 'No source excerpt is stored for this point.' : undefined,
    },
    feedback: missing ? 'Missing evidence' : 'Evidence open',
  };
}

/** Applies an intent even when a gesture already marked the deck busy. */
export function commitDeckIntent(state: DeckState, intent: SwipeIntent): DeckActionResult {
  const result = applyDeckIntent({ ...state, busy: false }, intent);
  if (!result.ok) {
    return {
      ok: false,
      state: { ...result.state, busy: state.busy },
      reason: result.reason,
    };
  }
  return {
    ok: true,
    state: { ...result.state, busy: true },
    feedback: result.feedback,
  };
}

function applyDetails(state: DeckState): DeckActionResult {
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.detailsOpen = !snapshot.detailsOpen;
  snapshot.evidenceOpen = false;
  return {
    ok: true,
    state: {
      ...state,
      undoStack: pushUndo(state),
      snapshot,
    },
  };
}

export function closeEvidence(state: DeckState): DeckState {
  if (!state.snapshot.evidenceOpen) {
    return state;
  }
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.evidenceOpen = false;
  return { ...state, snapshot };
}

export function closeDetails(state: DeckState): DeckState {
  if (!state.snapshot.detailsOpen) {
    return state;
  }
  const snapshot = cloneSnapshot(state.snapshot);
  snapshot.detailsOpen = false;
  return { ...state, snapshot };
}

function applyUndo(state: DeckState): DeckActionResult {
  if (state.undoStack.length === 0) {
    return { ok: false, state, reason: 'Nothing to undo' };
  }
  const undoStack = [...state.undoStack];
  const snapshot = undoStack.pop()!;
  return {
    ok: true,
    state: {
      ...state,
      undoStack,
      snapshot,
      lastFeedback: undefined,
    },
    feedback: 'Undone',
  };
}

export function intentForDirection(direction: 'left' | 'right' | 'up' | 'down'): SwipeIntent {
  switch (direction) {
    case 'left':
      return 'simplify';
    case 'right':
      return 'understood';
    case 'up':
      return 'bookmark';
    case 'down':
      return 'evidence';
  }
}
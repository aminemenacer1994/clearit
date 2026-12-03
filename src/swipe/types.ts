/** Four-direction swipe intents. Meanings are fixed for every deck. */
export type SwipeIntent = 'simplify' | 'understood' | 'bookmark' | 'evidence' | 'details' | 'undo';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down';

export type LockedAxis = 'none' | 'horizontal' | 'vertical';

export type ExplanationLevel = 0 | 1 | 2;

export type DeckCard = {
  id: string;
  category: string;
  heading: string;
  explanation: string;
  simplifyVariants: [string, string];
  facts: string[];
  evidence: { id: string; label: string; detail: string }[];
  warnings: string[];
};

export type DeckSnapshot = {
  cardIndex: number;
  explanationLevels: Record<string, ExplanationLevel>;
  bookmarks: Record<string, boolean>;
  understood: Record<string, boolean>;
  detailsOpen: boolean;
  evidenceOpen: boolean;
  completed: boolean;
};

export type DeckState = {
  cards: DeckCard[];
  snapshot: DeckSnapshot;
  undoStack: DeckSnapshot[];
  busy: boolean;
  gesturesEnabled: boolean;
  lastFeedback?: string;
};

export type DeckActionResult =
  | { ok: true; state: DeckState; feedback?: string }
  | { ok: false; state: DeckState; reason: string };
import type { SwipeIntent } from '@/swipe/types';

/** What is blocking progress — not separate product areas. */
export type StuckBarrierId =
  | 'understand'
  | 'missing-info'
  | 'what-to-say'
  | 'where-to-start'
  | 'technical';

export type StuckSurfaceId =
  | 'home'
  | 'deck'
  | 'deck-summary'
  | 'forms'
  | 'journey-summary'
  | 'library'
  | 'tool'
  | 'error';

export type StuckErrorKind = 'load' | 'unavailable' | 'unknown';

export type StuckContext = {
  surface: StuckSurfaceId;
  documentId?: string | null;
  cardId?: string | null;
  explanationLevel?: 0 | 1 | 2;
  /** Wording blob when available (avoids re-asking the user). */
  textHint?: string;
  errorKind?: StuckErrorKind;
};

export type StuckRecoveryKind = 'deck-intent' | 'route' | 'retry' | 'resume';

export type StuckRecoveryAction = {
  id: string;
  label: string;
  hint: string;
  kind: StuckRecoveryKind;
  pathname?: string;
  params?: Record<string, string>;
  deckIntent?: SwipeIntent;
  /** True when copy should signal a different approach than repeating simplify. */
  alternateApproach?: boolean;
};

export type StuckBarrierSpec = {
  id: StuckBarrierId;
  label: string;
  shortHint: string;
};
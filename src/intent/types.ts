/** Human intentions that frame capture, review, and follow-up — not separate apps. */
export type UserIntentionId = 'exit' | 'worth' | 'unstuck' | 'next';

export type IntentActionId =
  | 'protect'
  | 'ask'
  | 'truecost'
  | 'evidence'
  | 'decision'
  | 'crosscheck'
  | 'explain'
  | 'simplify'
  | 'forms'
  | 'recall'
  | 'reply'
  | 'reminder'
  | 'case'
  | 'daily-clear';

export type IntentActionKind = 'contextual-tool' | 'route' | 'deck';

export type IntentActionSpec = {
  id: IntentActionId;
  intention: UserIntentionId;
  label: string;
  hint: string;
  kind: IntentActionKind;
  /** Contextual tools map to entitlements FeatureKey where applicable. */
  feature?: 'reply' | 'ask' | 'truecost' | 'protect' | 'forms' | 'decision' | 'crosscheck';
  pathname?: string;
};
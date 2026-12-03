import type { StoredFact } from '@/knowledge/PersonalKnowledge';

export type ContextualToolId = 'reply' | 'ask' | 'truecost';

export type ReplyTone = 'concise' | 'neutral' | 'firm';

export type ReplyIntent = 'confirm' | 'dispute' | 'request-info' | 'acknowledge';

export type GroundedEvidence = {
  id: string;
  label: string;
  excerpt: string;
  uncertain?: boolean;
};

export type DocumentContext = {
  documentId: string;
  title: string;
  text: string;
  facts: StoredFact[];
  evidence: GroundedEvidence[];
  focusHeading?: string;
  focusSummary?: string;
};

export type ReplyMissingItem = {
  id: string;
  label: string;
  reason: string;
};

export type ReplyDraft = {
  body: string;
  tone: ReplyTone;
  intent: ReplyIntent;
  evidence: GroundedEvidence[];
  missing: ReplyMissingItem[];
  assumptions: string[];
};

export type AskQuestion = {
  id: string;
  prompt: string;
  reason: string;
  evidence: GroundedEvidence[];
  uncertain: boolean;
};

export type AskAnswer =
  | { kind: 'found'; text: string; evidence: GroundedEvidence[]; uncertain: boolean }
  | { kind: 'not-found'; text: string };

export type CostKind = 'recurring' | 'one-off' | 'introductory' | 'price-change';

export type CostLine = {
  id: string;
  label: string;
  kind: CostKind;
  amount: string | null;
  currency: string | null;
  period: string | null;
  sourceExcerpt: string | null;
  userSupplied: boolean;
  uncertain: boolean;
};

export type TrueCostAssumption = {
  id: string;
  label: string;
  value: string;
};

export type TrueCostBreakdownLine = {
  id: string;
  label: string;
  expression: string;
  result: string;
  committed: boolean;
};

export type TrueCostAlternative = {
  id: string;
  label: string;
  monthlyCommitted: string;
  monthlyEstimated: string;
  currency: string;
  note: string;
};

export type TrueCostResult = {
  currency: string | null;
  currencyConflict: boolean;
  lines: CostLine[];
  breakdown: TrueCostBreakdownLine[];
  assumptions: TrueCostAssumption[];
  committedTotal: string;
  estimatedFutureTotal: string;
  alternatives: TrueCostAlternative[];
  warnings: string[];
};

export type SavedContextualResult = {
  id: string;
  tool: ContextualToolId;
  documentId: string;
  title: string;
  body: string;
  savedAt: number;
};
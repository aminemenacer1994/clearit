import type { FactType } from '@/knowledge/types';

export type CaseStatus = 'open' | 'waiting' | 'resolved' | 'archived';

export type TimelineKind = 'document' | 'change' | 'reminder' | 'draft' | 'action' | 'outcome';

export type DraftState = 'draft' | 'sent';

export type ActionState = 'open' | 'completed';

export type OutcomeKind =
  | 'potential-reduction'
  | 'confirmed-change'
  | 'realised-refund'
  | 'realised-saving'
  | 'resolved-issue'
  | 'completed-action';

export type ValueStage = 'estimated' | 'confirmed' | 'realised';

export type Coverage = 'full' | 'partial';

export type Recurrence = 'one-off' | 'recurring';

export type DatedPeriod = {
  label: string;
  start: number;
  end: number;
};

export type OutcomeInput = {
  caseId?: string | null;
  documentId?: string | null;
  kind: OutcomeKind;
  amount?: string | null;
  currency?: string | null;
  coverage?: Coverage | null;
  originalAmount?: string | null;
  recurrence?: Recurrence | null;
  periodsInWindow?: number | null;
  periodUnit?: string | null;
  baseline?: DatedPeriod | null;
  comparison?: DatedPeriod | null;
  evidenceExcerpt?: string | null;
  evidenceFactId?: string | null;
  userConfirmed?: boolean;
  note?: string | null;
};

export type LedgerEntry = {
  id: string;
  caseId: string | null;
  documentId: string | null;
  sourceMissing: boolean;
  kind: OutcomeKind;
  stage: ValueStage;
  amount: string | null;
  currency: string | null;
  coverage: Coverage | null;
  originalAmount: string | null;
  recurrence: Recurrence | null;
  periodsInWindow: number | null;
  periodUnit: string | null;
  baseline: DatedPeriod | null;
  comparison: DatedPeriod | null;
  evidenceExcerpt: string | null;
  evidenceFactId: string | null;
  factMissing: boolean;
  userConfirmed: boolean;
  note: string;
  fingerprint: string;
  createdAt: number;
  updatedAt: number;
};

export type LedgerLine = {
  entryId: string;
  caseId: string | null;
  kind: OutcomeKind;
  stage: ValueStage;
  monetary: boolean;
  included: boolean;
  exclusionReason: string | null;
  calculation: string;
  windowAmount: string | null;
  currency: string | null;
  comparisonLabel: string | null;
  sourceMissing: boolean;
};

export type StageWindowTotal = {
  stage: ValueStage;
  currency: string;
  comparisonLabel: string;
  comparisonStart: number;
  comparisonEnd: number;
  total: string;
  expression: string;
};

export type LedgerHistory = {
  lines: LedgerLine[];
  windows: StageWindowTotal[];
};

export type RecallQuery = {
  text?: string;
  factType?: FactType;
  factValue?: string;
};

export type RecallLink = {
  documentId: string;
  title: string;
};

export type RecallHit = {
  documentId: string;
  title: string;
  excerpt: string;
  factId: string | null;
  factType: FactType | null;
  factValue: string | null;
  linked: RecallLink[];
};

export type RecallAnswer = {
  kind: 'grounded' | 'not-found';
  text: string;
  hits: RecallHit[];
};

export type CaseRecord = {
  id: string;
  title: string;
  status: CaseStatus;
  createdAt: number;
  updatedAt: number;
};

export type ConnectedLink = RecallLink & {
  via: 'case' | 'confirmed' | 'organisation';
};

export type ConnectedRecord = {
  documentId: string;
  title: string;
  alsoLinked: ConnectedLink[];
};

export type CaseOverview = {
  caseId: string;
  title: string;
  status: CaseStatus;
  records: ConnectedRecord[];
};

export type TimelineItem = {
  id: string;
  kind: TimelineKind;
  title: string;
  detail: string;
  occurredAt: number;
  documentId: string | null;
  sourceMissing: boolean;
  draftState: DraftState | null;
  actionState: ActionState | null;
};

export type CaseView = {
  overview: CaseOverview;
  timeline: TimelineItem[];
  history: LedgerHistory;
};

export const OUTCOME_KINDS: OutcomeKind[] = [
  'potential-reduction',
  'confirmed-change',
  'realised-refund',
  'realised-saving',
  'resolved-issue',
  'completed-action',
];

export function outcomeKindLabel(kind: OutcomeKind): string {
  switch (kind) {
    case 'potential-reduction':
      return 'Potential cost reduction';
    case 'confirmed-change':
      return 'Confirmed negotiated change';
    case 'realised-refund':
      return 'Realised refund';
    case 'realised-saving':
      return 'Realised saving';
    case 'resolved-issue':
      return 'Resolved issue';
    case 'completed-action':
      return 'Completed action';
  }
}

export function stageForKind(kind: OutcomeKind): ValueStage {
  switch (kind) {
    case 'potential-reduction':
      return 'estimated';
    case 'confirmed-change':
      return 'confirmed';
    case 'realised-refund':
    case 'realised-saving':
      return 'realised';
    case 'resolved-issue':
    case 'completed-action':
      return 'confirmed';
  }
}

export function isMonetaryKind(kind: OutcomeKind): boolean {
  return kind !== 'resolved-issue' && kind !== 'completed-action';
}

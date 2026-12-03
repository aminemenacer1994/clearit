import type { FactType } from '@/knowledge/types';

export type DocumentType = 'invoice' | 'renewal' | 'notice' | 'statement' | 'unknown';

export type FactRole =
  | 'period-total'
  | 'fee'
  | 'rate'
  | 'renewal'
  | 'obligation'
  | 'condition'
  | 'other-date';

export type SnapshotFact = {
  role: FactRole;
  factType: FactType;
  valueText: string;
  userCorrected: boolean;
};

export type RecordSnapshot = {
  documentId: string;
  versionId: string;
  versionNumber: number;
  title: string;
  contentHash: string;
  text: string;
  organisationName: string | null;
  documentType: DocumentType;
  accountReference: string | null;
  billingPeriod: string | null;
  facts: SnapshotFact[];
};

export type RawRecord = {
  documentId: string;
  versionId: string;
  versionNumber: number;
  title: string;
  contentHash: string;
  text: string;
  organisationName?: string | null;
  documentType?: DocumentType | null;
  accountReference?: string | null;
  billingPeriod?: string | null;
  facts?: {
    factType: FactType;
    valueText: string;
    userCorrected?: boolean;
  }[];
};

export type MatchKind = 'exact-duplicate' | 'possible-related';

export type MatchSuggestion = {
  documentId: string;
  otherDocumentId: string;
  kind: MatchKind;
  reasons: string[];
};

export type ChangeKind = 'changed' | 'missing' | 'added' | 'not-compared';

export type MaterialChange = {
  key: string;
  kind: ChangeKind;
  role: FactRole;
  factType: FactType;
  previousText: string | null;
  currentText: string | null;
  previousNormalised: string | null;
  currentNormalised: string | null;
  material: boolean;
  reason: string;
  userCorrected: boolean;
};

export type PeriodRelation = 'same' | 'different' | 'unknown';

export type ChangeReport = {
  period: PeriodRelation;
  changes: MaterialChange[];
  fingerprint: string;
};

export type Opportunity = {
  id: 'check-renewal' | 'check-duplicate-charge' | 'check-saved-copy' | 'compare-terms' | 'check-fee';
  text: string;
};

export type Money = {
  currency: 'GBP' | 'USD' | 'EUR';
  minor: number;
};

export type RecordRole =
  | 'quote'
  | 'invoice'
  | 'contract'
  | 'bill'
  | 'terms'
  | 'estimate'
  | 'charge'
  | 'unspecified';

export type SelectedRecord = {
  id: string;
  title: string;
  text: string;
};

export type DifferenceField = 'quantity' | 'price' | 'line-item' | 'fee' | 'date' | 'condition';

export type DifferenceKind = 'contradiction' | 'missing' | 'not-compared';

export type ComparedValue = {
  recordId: string;
  recordTitle: string;
  display: string | null;
  excerpt: string | null;
};

export type MaterialDifference = {
  id: string;
  field: DifferenceField;
  kind: DifferenceKind;
  label: string;
  material: boolean;
  values: ComparedValue[];
  reason: string;
};

export type ExtractedItem = {
  key: string;
  label: string;
  quantity: number | null;
  quantityText: string | null;
  unitText: string | null;
  unitNormalised: string | null;
  lineText: string | null;
  lineNormalised: string | null;
  condition: string | null;
  excerpt: string;
};

export type ExtractedFee = {
  key: string;
  label: string;
  text: string | null;
  normalised: string | null;
  excerpt: string;
};

export type ExtractedDate = {
  key: string;
  label: string;
  text: string;
  normalised: string | null;
  excerpt: string;
};

export type ExtractedCondition = {
  key: string;
  label: string;
  text: string;
  normalised: string;
  excerpt: string;
};

export type ExtractedRecord = {
  id: string;
  title: string;
  role: RecordRole;
  roleExcerpt: string | null;
  issued: string | null;
  issuedText: string | null;
  issuedExcerpt: string | null;
  items: ExtractedItem[];
  fees: ExtractedFee[];
  dates: ExtractedDate[];
  conditions: ExtractedCondition[];
};

export type CrosscheckReport = {
  pairLabel: string;
  boundary: string;
  records: ExtractedRecord[];
  differences: MaterialDifference[];
};

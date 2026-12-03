export type AdviceKind = 'protect' | 'forms' | 'decision' | 'exit' | 'worth';

export type ClauseKind =
  | 'renewal'
  | 'cancellation'
  | 'penalty'
  | 'data-permission'
  | 'payment'
  | 'unusual';

export type ClauseFinding = {
  id: string;
  kind: ClauseKind;
  heading: string;
  excerpt: string;
  meaning: string;
  personalImpact: string;
  questions: string[];
  incomplete: boolean;
  contradictory: boolean;
};

export type ProtectAnalysis = {
  findings: ClauseFinding[];
  incompleteContract: boolean;
  contradictions: string[];
  boundary: string;
};

export type FieldRequirement = 'required' | 'optional' | 'unspecified' | 'conflicting';

export type FormFieldCard = {
  id: string;
  label: string;
  requested: string;
  whyItMayBeRequired: string;
  informationNeeded: string;
  sourceInstructions: string;
  sensitivity: 'sensitive' | 'ordinary';
  requirement: FieldRequirement;
  missing: boolean;
  contradictory: boolean;
};

export type MissingChecklistItem = {
  id: string;
  label: string;
  sensitive: boolean;
  notedPresent: boolean;
};

export type FormsAnalysis = {
  fields: FormFieldCard[];
  checklist: MissingChecklistItem[];
  contradictions: string[];
  storesFieldValues: false;
  allowsAutoComplete: false;
  allowsSignature: false;
  allowsSubmission: false;
  boundary: string;
};

export const DECISION_AXES = ['cost', 'commitment', 'convenience', 'constraints'] as const;

export type DecisionAxis = (typeof DECISION_AXES)[number];

export type PrioritySelection = Record<DecisionAxis, boolean>;

export type ComparisonCell = {
  axis: DecisionAxis;
  display: string;
  known: boolean;
  assumption: string | null;
  excerpt: string | null;
};

export type DecisionOption = {
  id: string;
  label: string;
  cells: ComparisonCell[];
};

export type DecisionTradeoff = {
  id: string;
  axis: DecisionAxis | null;
  text: string;
};

export type DecisionComparison = {
  options: DecisionOption[];
  priorities: PrioritySelection;
  tradeoffs: DecisionTradeoff[];
  equalAlternatives: boolean;
  unknowns: string[];
  assumptions: string[];
  choosesOption: false;
  boundary: string;
};

export type SavedAdvice = {
  id: string;
  kind: AdviceKind;
  documentId: string;
  title: string;
  editedSummary: string;
  userReasoning: string;
  priorities: PrioritySelection | null;
  checklistMarks: Record<string, boolean>;
  createdAt: number;
  updatedAt: number;
};

export type AdviceInput = {
  kind: AdviceKind;
  documentId: string;
  title: string;
  editedSummary: string;
  userReasoning: string;
  priorities: PrioritySelection | null;
  checklistMarks: Record<string, boolean>;
};

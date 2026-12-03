import type { GroundedEvidence } from '@/contextual/types';

export type ExitRouteStatus = 'documented' | 'not-found' | 'unclear';

export type ExitSectionId =
  | 'commitment'
  | 'exit-route'
  | 'cancellation'
  | 'notice'
  | 'deadline'
  | 'fee'
  | 'alternative'
  | 'missing';

export type ExitSection = {
  id: ExitSectionId;
  title: string;
  body: string;
  contractual: boolean;
  evidence: GroundedEvidence[];
  uncertain: boolean;
};

export type ExitAssessment = {
  commitmentSummary: string;
  exitRouteStatus: ExitRouteStatus;
  sections: ExitSection[];
  contradictions: string[];
  boundary: string;
  contractualNote: string;
  disclaimer: string;
};

export type WorthVerdictId = 'worth-considering' | 'limited-benefit' | 'insufficient-information';

export type WorthAssessment = {
  verdict: WorthVerdictId;
  verdictTitle: string;
  verdictSummary: string;
  financialBenefit: string | null;
  effortEstimate: string;
  actionCosts: string[];
  uncertaintyNotes: string[];
  alternatives: string[];
  nextActions: string[];
  boundary: string;
};
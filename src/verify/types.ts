export type VerifyStatus = 'supported' | 'conflicting' | 'insufficient' | 'unable_to_verify';

export type SourceStance = 'supports' | 'conflicts' | 'insufficient' | 'unusable';

export type VerificationSource = {
  url: string;
  title: string;
  publishedAt: string | null;
  updatedAt: string | null;
  retrievedAt: string | null;
  evidence: string;
  stance: SourceStance;
  outdated: boolean;
  note: string;
};

export type VerificationResult = {
  status: VerifyStatus;
  statusLabel: string;
  claim: string;
  retrievedAt: string | null;
  retryable: boolean;
  uncertainty: string;
  sources: VerificationSource[];
  discarded: number;
};

export type VerifyRequest = {
  claim: string;
  consent: { transmitQuery: true };
};

export type VerifyTransport = (payload: VerifyRequest) => Promise<VerificationResult>;

export const STATUS_LABEL: Record<VerifyStatus, string> = {
  supported: 'Supported by retrieved evidence',
  conflicting: 'Conflicting evidence',
  insufficient: 'Insufficient evidence',
  unable_to_verify: 'Unable to verify',
};

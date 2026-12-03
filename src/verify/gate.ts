export type VerifyGate = {
  enabled: boolean;
  providerValidated: boolean;
  securityValidated: boolean;
  evidenceQualityValidated: boolean;
};

/** Closed until a retrieval provider, security review, and evidence checks are validated. */
export const closedVerifyGate: VerifyGate = {
  enabled: false,
  providerValidated: false,
  securityValidated: false,
  evidenceQualityValidated: false,
};

export function readVerifyGate(): VerifyGate {
  return closedVerifyGate;
}

export function verifyReady(gate: VerifyGate = readVerifyGate()): boolean {
  return gate.enabled && gate.providerValidated && gate.securityValidated && gate.evidenceQualityValidated;
}

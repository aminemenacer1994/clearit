import { verifyReady, type VerifyGate, readVerifyGate } from '@/verify/gate';
import { redactQuery } from '@/verify/redactQuery';
import { safePublicHttpsUrl } from '@/verify/safeLink';
import {
  STATUS_LABEL,
  type VerificationResult,
  type VerificationSource,
  type VerifyStatus,
  type VerifyTransport,
} from '@/verify/types';

const STATUSES: VerifyStatus[] = ['supported', 'conflicting', 'insufficient', 'unable_to_verify'];

export async function requestVerification(
  input: { claim: string; consent: boolean; documentText?: string },
  options?: { gate?: VerifyGate; transport?: VerifyTransport },
): Promise<VerificationResult> {
  void input.documentText;
  if (!input.consent) {
    return unable('Consent is required before any terms are sent. Nothing was sent.', false, input.claim.trim());
  }
  const redacted = redactQuery(input.claim);
  if (!redacted.ok) {
    return unable(redacted.reason, false, input.claim.trim().slice(0, 160));
  }
  const gate = options?.gate ?? readVerifyGate();
  if (!verifyReady(gate)) {
    return unable(
      'Verify stays off until the retrieval provider, security checks, and evidence quality are validated. Nothing was sent.',
      false,
      redacted.claim,
    );
  }
  const transport = options?.transport;
  if (!transport) {
    return unable('No verification service is configured on this device. Nothing was retrieved.', false, redacted.claim);
  }
  try {
    const result = await transport({ claim: redacted.claim, consent: { transmitQuery: true } });
    return sanitiseVerification(result, redacted.claim);
  } catch {
    return unable('The verification service could not be reached. You can try again. No result was invented.', true, redacted.claim);
  }
}

export function sanitiseVerification(result: VerificationResult, claim: string): VerificationResult {
  const status = STATUSES.includes(result.status) ? result.status : 'unable_to_verify';
  const sources = (Array.isArray(result.sources) ? result.sources : []).filter(usableSource);
  const dropped = (Array.isArray(result.sources) ? result.sources.length : 0) - sources.length;
  const supported = sources.some((source) => source.stance === 'supports' && source.outdated !== true && source.evidence.trim() !== '');
  if (status === 'supported' && !supported) {
    return unable(
      'No retrieved source was available, so this claim was not marked supported.',
      false,
      claim,
    );
  }
  if ((status === 'supported' || status === 'conflicting') && dropped > 0) {
    return unable(
      'A retrieved link was unsafe and was discarded. The claim was not treated as verified.',
      false,
      claim,
    );
  }
  if (sources.length === 0 && status !== 'unable_to_verify') {
    return unable('Retrieved sources could not be shown safely. No verification was recorded.', false, claim);
  }
  return {
    status,
    statusLabel: STATUS_LABEL[status],
    claim,
    retrievedAt: typeof result.retrievedAt === 'string' ? result.retrievedAt : null,
    retryable: result.retryable === true,
    uncertainty: typeof result.uncertainty === 'string' && result.uncertainty.trim() !== ''
      ? result.uncertainty
      : STATUS_LABEL[status],
    sources,
    discarded: Math.max(0, result.discarded ?? 0) + dropped,
  };
}

function usableSource(source: VerificationSource): boolean {
  const stances = ['supports', 'conflicts', 'insufficient', 'unusable'];
  return (
    !!source &&
    typeof source.url === 'string' &&
    safePublicHttpsUrl(source.url) &&
    typeof source.title === 'string' &&
    typeof source.evidence === 'string' &&
    stances.includes(source.stance)
  );
}

function unable(uncertainty: string, retryable: boolean, claim: string): VerificationResult {
  return {
    status: 'unable_to_verify',
    statusLabel: STATUS_LABEL.unable_to_verify,
    claim,
    retrievedAt: null,
    retryable,
    uncertainty,
    sources: [],
    discarded: 0,
  };
}

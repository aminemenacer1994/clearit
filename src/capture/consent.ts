import { CaptureError } from '@/capture/types';

/**
 * Group 5 does not transmit captures.
 * A later group must call this before any external AI request, and only after the person agrees.
 */
export function assertExternalAiConsent(consentGiven: boolean): void {
  if (consentGiven !== true) {
    throw new CaptureError(
      'ClearIt does not send captures to an external AI service.',
      'consent-required',
    );
  }
}

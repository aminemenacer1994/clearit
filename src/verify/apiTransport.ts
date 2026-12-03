import type { VerifyTransport } from '@/verify/types';

/**
 * The device has no signed-in session. A bearer token in EXPO_PUBLIC_* would be
 * compiled into the app binary, so this build never attaches API credentials.
 * Callers that already hold a transport (tests, a future session) pass it in.
 */
export function readVerifyTransport(): VerifyTransport | undefined {
  return undefined;
}

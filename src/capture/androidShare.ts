import { Platform } from 'react-native';
import { clearSharedPayloads, getSharedPayloads, type SharePayload } from 'expo-sharing';

import { interpretAndroidShares, type ShareDecision } from '@/capture/shareIntake';
import type { CaptureIssueCode } from '@/capture/types';

export type AndroidShareIntake =
  | { type: 'empty' }
  | { type: 'text'; text: string }
  | { type: 'file'; filename: string; mime: string | null; bytes: Uint8Array; localUri: string }
  | { type: 'rejected'; code: CaptureIssueCode; message: string };

export function hasPendingAndroidShare(): boolean {
  if (Platform.OS !== 'android') {
    return false;
  }
  try {
    return getSharedPayloads().length > 0;
  } catch {
    return false;
  }
}

/**
 * Reads one Android share into memory, then clears the system copy.
 * Does nothing on iOS. The iOS share extension is not enabled.
 */
export async function consumeAndroidShare(deps: {
  readBytes: (uri: string) => Promise<Uint8Array>;
  ownCopy: (bytes: Uint8Array, extension: string) => Promise<string>;
}): Promise<AndroidShareIntake> {
  if (Platform.OS !== 'android') {
    return { type: 'empty' };
  }
  let payloads: SharePayload[] = [];
  try {
    payloads = getSharedPayloads();
  } catch {
    return { type: 'empty' };
  }
  const decision = interpretAndroidShares(payloads);
  if (decision.type === 'empty') {
    return decision;
  }
  if (decision.type === 'rejected' || decision.type === 'text') {
    clearQuietly();
    return decision;
  }

  try {
    const bytes = await deps.readBytes(decision.uri);
    clearQuietly();
    const extension = extensionFor(decision.filename, decision.mime);
    const localUri = await deps.ownCopy(bytes, extension);
    return {
      type: 'file',
      filename: decision.filename,
      mime: decision.mime,
      bytes,
      localUri,
    };
  } catch {
    clearQuietly();
    return { type: 'rejected', code: 'unreadable', message: 'The shared file could not be read.' };
  }
}

export function shareDecisionMessage(decision: ShareDecision): string | null {
  return decision.type === 'rejected' ? decision.message : null;
}

function clearQuietly(): void {
  try {
    clearSharedPayloads();
  } catch {
    // The payload may already have been cleared.
  }
}

function extensionFor(filename: string, mime: string | null): string {
  const fromName = filename.includes('.') ? filename.split('.').pop() : '';
  if (fromName && /^[a-z0-9]{1,5}$/i.test(fromName)) {
    return fromName.toLowerCase();
  }
  if (mime === 'application/pdf') {
    return 'pdf';
  }
  if (mime === 'image/png') {
    return 'png';
  }
  if (mime === 'image/webp') {
    return 'webp';
  }
  if (mime === 'image/gif') {
    return 'gif';
  }
  if (mime?.startsWith('text/')) {
    return 'txt';
  }
  return 'jpg';
}

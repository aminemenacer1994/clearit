import { CAPTURE_LIMITS } from '@/capture/limits';
import type { CaptureIssueCode } from '@/capture/types';

export type RawSharePayload = {
  value?: string;
  shareType?: string;
  mimeType?: string;
};

export type ShareDecision =
  | { type: 'empty' }
  | { type: 'text'; text: string }
  | { type: 'file'; uri: string; mime: string | null; filename: string }
  | { type: 'rejected'; code: CaptureIssueCode; message: string };

const REMOTE = /^https?:\/\//i;

/**
 * Android ACTION_SEND intake.
 * URLs are not fetched. One file or one block of text is accepted.
 */
export function interpretAndroidShares(payloads: RawSharePayload[]): ShareDecision {
  if (payloads.length === 0) {
    return { type: 'empty' };
  }
  if (payloads.length > 1) {
    return {
      type: 'rejected',
      code: 'unsupported-type',
      message: 'Share one file or one block of text at a time.',
    };
  }

  const payload = payloads[0];
  if (!payload) {
    return { type: 'empty' };
  }
  const shareType = payload.shareType ?? 'text';
  const value = payload.value ?? '';

  if (shareType === 'url') {
    return {
      type: 'rejected',
      code: 'unsupported-type',
      message: 'Links stay where they are. ClearIt does not download them. Paste the text or share the file.',
    };
  }
  if (shareType === 'audio' || shareType === 'video') {
    return {
      type: 'rejected',
      code: 'unsupported-type',
      message: 'Audio and video are not supported.',
    };
  }
  if (shareType === 'text') {
    if (!value.trim()) {
      return { type: 'rejected', code: 'unreadable', message: 'The shared text is empty.' };
    }
    if (value.length > CAPTURE_LIMITS.maxCharacters) {
      return { type: 'rejected', code: 'too-large', message: 'This text is too long.' };
    }
    return { type: 'text', text: value };
  }
  if (shareType === 'image' || shareType === 'file') {
    if (!value.trim()) {
      return { type: 'rejected', code: 'unreadable', message: 'The shared file could not be read.' };
    }
    if (REMOTE.test(value.trim())) {
      return {
        type: 'rejected',
        code: 'unsupported-type',
        message: 'Links stay where they are. ClearIt does not download them.',
      };
    }
    const filename = filenameFromUri(value);
    return { type: 'file', uri: value, mime: payload.mimeType ?? null, filename };
  }
  return { type: 'rejected', code: 'unsupported-type', message: 'This shared item is not supported.' };
}

function filenameFromUri(uri: string): string {
  const path = uri.split('?')[0] ?? uri;
  const base = path.split('/').pop() ?? '';
  const cleaned = base.replace(/[^\p{L}\p{N}._-]+/gu, '').slice(0, 120);
  return cleaned || 'shared-file';
}

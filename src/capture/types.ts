export type CaptureSource = 'camera' | 'photo' | 'document' | 'paste' | 'android-share';

export type CaptureIssueCode =
  | 'permission-denied'
  | 'cancelled'
  | 'unreadable'
  | 'password-protected'
  | 'unsupported-type'
  | 'too-large'
  | 'consent-required';

export type CaptureWarningCode = 'ocr-unavailable' | 'unrecognized' | 'short-text';

export class CaptureError extends Error {
  readonly code: CaptureIssueCode;

  constructor(message: string, code: CaptureIssueCode) {
    super(message);
    this.name = 'CaptureError';
    this.code = code;
  }
}

export function isCaptureError(error: unknown): error is CaptureError {
  return error instanceof CaptureError;
}

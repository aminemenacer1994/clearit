import { CAPTURE_LIMITS } from '@/capture/limits';
import { extractPdf } from '@/capture/pdfText';
import { CaptureError, type CaptureSource, type CaptureWarningCode } from '@/capture/types';
import { decodeTextDocument, titleFromFilename, titleFromText, validateCaptureBytes } from '@/capture/validateCapture';

export type CaptureProgress =
  | { stage: 'validating' }
  | { stage: 'reading'; page: number; pages: number }
  | { stage: 'recognizing'; page: number; pages: number }
  | { stage: 'review' };

export type CaptureDraft = {
  title: string;
  text: string;
  sourceLabel: string;
  warnings: CaptureWarningCode[];
  imageUri: string | null;
  canRotate: boolean;
};

export type CaptureDraftInput =
  | { source: 'paste' | 'android-share'; text: string }
  | {
      source: Exclude<CaptureSource, 'paste'>;
      filename: string;
      mime: string | null;
      bytes: Uint8Array;
      localUri: string;
      rotation?: number;
    };

export type CaptureDraftDeps = {
  recognize: (uri: string) => Promise<{ text: string; ran: boolean }>;
  prepareImage: (uri: string, rotation: number) => Promise<string>;
  writeTemp: (bytes: Uint8Array, extension: string) => Promise<string>;
  remove: (uri: string) => Promise<void>;
  onProgress?: (progress: CaptureProgress) => void;
};

const SOURCE_LABEL: Record<CaptureSource, string> = {
  camera: 'Camera photo',
  photo: 'Selected photo',
  document: 'Document',
  paste: 'Pasted text',
  'android-share': 'Android share',
};

export function progressLabel(progress: CaptureProgress): string {
  if (progress.stage === 'validating') {
    return 'Checking the file…';
  }
  if (progress.stage === 'reading') {
    return `Reading page ${progress.page} of ${progress.pages}…`;
  }
  if (progress.stage === 'recognizing') {
    return progress.pages <= 1
      ? 'Reading the picture…'
      : `Reading page ${progress.page} of ${progress.pages}…`;
  }
  return 'Ready to review.';
}

export function warningsForRecognition(text: string, ran: boolean): CaptureWarningCode[] {
  if (!ran) {
    return ['ocr-unavailable'];
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return ['unrecognized'];
  }
  if (trimmed.length < CAPTURE_LIMITS.shortTextCharacters) {
    return ['short-text'];
  }
  return [];
}

export function warningMessage(code: CaptureWarningCode): string {
  if (code === 'ocr-unavailable') {
    return 'This picture could not be read on this install. Type the text below, or try a clearer photo.';
  }
  if (code === 'unrecognized') {
    return 'No text was found. The picture may be blurry or turned the wrong way. This install reads Latin letters. You can type the text.';
  }
  return 'Only a little text was found. Check the picture, then correct anything that looks wrong.';
}

export async function buildCaptureDraft(input: CaptureDraftInput, deps: CaptureDraftDeps): Promise<CaptureDraft> {
  deps.onProgress?.({ stage: 'validating' });
  if ('text' in input) {
    return textDraft(input.source, input.text, input.source === 'android-share' ? 'Shared text' : 'Pasted text');
  }

  const validated = validateCaptureBytes({
    bytes: input.bytes,
    declaredMime: input.mime,
    filename: input.filename,
  });
  if (validated.kind === 'text') {
    deps.onProgress?.({ stage: 'reading', page: 1, pages: 1 });
    const text = decodeTextDocument(input.bytes);
    const draft = textDraft(input.source, text, titleFromFilename(input.filename));
    deps.onProgress?.({ stage: 'review' });
    return draft;
  }
  if (validated.kind === 'pdf') {
    return pdfDraft(input, deps);
  }
  return imageDraft(input, deps, titleFromFilename(input.filename));
}

async function pdfDraft(
  input: Extract<CaptureDraftInput, { bytes: Uint8Array }>,
  deps: CaptureDraftDeps,
): Promise<CaptureDraft> {
  deps.onProgress?.({ stage: 'reading', page: 1, pages: 1 });
  const pdf = extractPdf(input.bytes);
  const scanned = pdf.text.trim().length < CAPTURE_LIMITS.shortTextCharacters && pdf.images.length > 0;
  if (!scanned) {
    const draft = textDraft(input.source, pdf.text, titleFromFilename(input.filename));
    deps.onProgress?.({ stage: 'review' });
    return draft;
  }

  const parts: string[] = [];
  let ran = false;
  const created: string[] = [];
  try {
    for (let page = 0; page < pdf.images.length; page += 1) {
      const image = pdf.images[page];
      if (!image) {
        continue;
      }
      deps.onProgress?.({ stage: 'recognizing', page: page + 1, pages: pdf.images.length });
      const tempUri = await deps.writeTemp(image.bytes, 'jpg');
      created.push(tempUri);
      const prepared = await deps.prepareImage(tempUri, image.rotation);
      if (prepared !== tempUri) {
        created.push(prepared);
      }
      const recognized = await deps.recognize(prepared);
      ran = ran || recognized.ran;
      if (recognized.text.trim()) {
        parts.push(recognized.text.trim());
      }
    }
  } finally {
    await removeAll(created, deps.remove);
  }

  const text = parts.join('\n\n');
  assertLength(text);
  deps.onProgress?.({ stage: 'review' });
  return {
    title: titleFromText(text, titleFromFilename(input.filename)),
    text,
    sourceLabel: SOURCE_LABEL[input.source],
    warnings: warningsForRecognition(text, ran),
    imageUri: null,
    canRotate: false,
  };
}

async function imageDraft(
  input: Extract<CaptureDraftInput, { bytes: Uint8Array }>,
  deps: CaptureDraftDeps,
  fallbackTitle: string,
): Promise<CaptureDraft> {
  deps.onProgress?.({ stage: 'recognizing', page: 1, pages: 1 });
  const rotation = normalizeRotation(input.rotation ?? 0);
  const prepared = await deps.prepareImage(input.localUri, rotation);
  let recognized: { text: string; ran: boolean };
  try {
    recognized = await deps.recognize(prepared);
  } catch (error) {
    if (prepared !== input.localUri) {
      await deps.remove(prepared);
    }
    throw error;
  }
  const text = recognized.text.trim();
  assertLength(text);
  deps.onProgress?.({ stage: 'review' });
  return {
    title: titleFromText(text, fallbackTitle),
    text,
    sourceLabel: SOURCE_LABEL[input.source],
    warnings: warningsForRecognition(text, recognized.ran),
    imageUri: prepared,
    canRotate: true,
  };
}

function textDraft(source: CaptureSource, text: string, fallbackTitle: string): CaptureDraft {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new CaptureError('There is no text to store.', 'unreadable');
  }
  assertLength(trimmed);
  return {
    title: titleFromText(trimmed, fallbackTitle),
    text: trimmed,
    sourceLabel: SOURCE_LABEL[source],
    warnings: [],
    imageUri: null,
    canRotate: false,
  };
}

function assertLength(text: string): void {
  if (text.length > CAPTURE_LIMITS.maxCharacters) {
    throw new CaptureError('This document is too long to store.', 'too-large');
  }
}

function normalizeRotation(rotation: number): number {
  const turns = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  return turns;
}

async function removeAll(uris: string[], remove: (uri: string) => Promise<void>): Promise<void> {
  for (const uri of uris) {
    try {
      await remove(uri);
    } catch {
      // Temporary files may already be gone.
    }
  }
}

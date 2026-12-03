import { CAPTURE_LIMITS } from '@/capture/limits';
import { CaptureError } from '@/capture/types';

export type CaptureFileKind = 'pdf' | 'jpeg' | 'png' | 'webp' | 'gif' | 'text';

export type ValidatedCapture = {
  kind: CaptureFileKind;
  mime: string;
};

const TEXT_EXTENSIONS = ['.txt', '.md', '.markdown', '.csv'];
const TEXT_MIMES = new Set(['text/plain', 'text/markdown', 'text/csv', 'text/comma-separated-values']);

export function validateCaptureBytes(input: {
  bytes: Uint8Array;
  declaredMime: string | null;
  filename: string;
}): ValidatedCapture {
  if (input.bytes.byteLength === 0) {
    throw new CaptureError('This file is empty.', 'unreadable');
  }
  if (input.bytes.byteLength > CAPTURE_LIMITS.maxFileBytes) {
    throw new CaptureError('This file is too large.', 'too-large');
  }

  const declared = normalizeMime(input.declaredMime);
  const sniffed = sniff(input.bytes);
  if (sniffed === 'pdf') {
    assertCompatible(declared, 'application/pdf', 'pdf');
    return { kind: 'pdf', mime: 'application/pdf' };
  }
  if (sniffed === 'jpeg' || sniffed === 'png' || sniffed === 'webp' || sniffed === 'gif') {
    const mime =
      sniffed === 'jpeg' ? 'image/jpeg' : sniffed === 'png' ? 'image/png' : sniffed === 'webp' ? 'image/webp' : 'image/gif';
    assertCompatible(declared, mime, 'image');
    return { kind: sniffed, mime };
  }

  if (!isTextCandidate(declared, input.filename)) {
    throw new CaptureError('This file type is not supported.', 'unsupported-type');
  }
  if (declared && !TEXT_MIMES.has(declared) && declared !== 'application/octet-stream') {
    throw new CaptureError('The file type does not match its contents.', 'unsupported-type');
  }
  if (looksLikeHtml(input.bytes)) {
    throw new CaptureError('HTML files are not supported.', 'unsupported-type');
  }
  if (!isReadableText(input.bytes)) {
    throw new CaptureError('This text file could not be read.', 'unreadable');
  }
  return { kind: 'text', mime: declared && TEXT_MIMES.has(declared) ? declared : 'text/plain' };
}

export function decodeTextDocument(bytes: Uint8Array): string {
  if (bytes.byteLength >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function titleFromFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? '';
  const noExt = base.replace(/\.[^.]+$/, '');
  const cleaned = noExt.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 80) || 'Capture';
}

export function titleFromText(text: string, fallback: string): string {
  const line = text
    .split('\n')
    .map((item) => item.trim())
    .find((item) => item.length > 0);
  if (!line) {
    return fallback;
  }
  return line.replace(/\s+/g, ' ').slice(0, 80);
}

function assertCompatible(declared: string | null, mime: string, group: 'pdf' | 'image'): void {
  if (!declared || declared === 'application/octet-stream') {
    return;
  }
  if (group === 'pdf' && declared !== 'application/pdf') {
    throw new CaptureError('The file type does not match its contents.', 'unsupported-type');
  }
  if (group === 'image' && !declared.startsWith('image/')) {
    throw new CaptureError('The file type does not match its contents.', 'unsupported-type');
  }
  if (group === 'image' && declared !== mime && declared !== 'image/*') {
    // A JPEG named image/jpg is still an image. Sniffed bytes win when both are images.
    return;
  }
}

function isTextCandidate(declared: string | null, filename: string): boolean {
  const lower = filename.toLowerCase();
  if (TEXT_EXTENSIONS.some((extension) => lower.endsWith(extension))) {
    return true;
  }
  return declared != null && TEXT_MIMES.has(declared);
}

function isReadableText(bytes: Uint8Array): boolean {
  const utf16 =
    bytes.byteLength >= 2 &&
    ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff));
  if (utf16) {
    try {
      const text = decodeTextDocument(bytes);
      return !text.includes('\u0000');
    } catch {
      return false;
    }
  }
  if (bytes.includes(0)) {
    return false;
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

function looksLikeHtml(bytes: Uint8Array): boolean {
  const sample = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 240)).trim().toLowerCase();
  return sample.startsWith('<!doctype html') || sample.startsWith('<html') || sample.startsWith('<head') || sample.startsWith('<body');
}

function normalizeMime(mime: string | null): string | null {
  if (!mime) {
    return null;
  }
  const base = mime.split(';')[0]?.trim().toLowerCase() ?? '';
  return base || null;
}

function sniff(bytes: Uint8Array): 'pdf' | 'jpeg' | 'png' | 'webp' | 'gif' | null {
  if (starts(bytes, [0x25, 0x50, 0x44, 0x46])) {
    return 'pdf';
  }
  if (starts(bytes, [0xff, 0xd8, 0xff])) {
    return 'jpeg';
  }
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) {
    return 'png';
  }
  if (starts(bytes, [0x47, 0x49, 0x46, 0x38])) {
    return 'gif';
  }
  if (
    starts(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

function starts(bytes: Uint8Array, magic: number[]): boolean {
  if (bytes.byteLength < magic.length) {
    return false;
  }
  return magic.every((byte, index) => bytes[index] === byte);
}

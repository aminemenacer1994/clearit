import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { zlibSync } from 'fflate';

import { buildCaptureDraft, progressLabel, warningsForRecognition } from '@/capture/buildCaptureDraft';
import { assertExternalAiConsent } from '@/capture/consent';
import { CAPTURE_LIMITS } from '@/capture/limits';
import { redirectSharedPath } from '@/capture/nativeIntent';
import { extractPdf, extractPdfOperators } from '@/capture/pdfText';
import { interpretAndroidShares } from '@/capture/shareIntake';
import { CaptureError } from '@/capture/types';
import { validateCaptureBytes } from '@/capture/validateCapture';

const encoder = new TextEncoder();

function textBytes(value: string): Uint8Array {
  return encoder.encode(value);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function pdfStream(dict: string, data: Uint8Array, trailer = '<< >>'): Uint8Array {
  const header = textBytes(`%PDF-1.4\n1 0 obj\n<< ${dict} /Length ${data.length} >>\nstream\n`);
  const footer = textBytes(`\nendstream\nendobj\ntrailer\n${trailer}\n%%EOF\n`);
  return concat([header, data, footer]);
}

const deps = {
  recognize: async () => ({ text: 'Recognized notice', ran: true }),
  prepareImage: async (uri: string) => uri,
  writeTemp: async () => 'file:///tmp/page.jpg',
  remove: async () => undefined,
};

describe('capture validation', () => {
  it('accepts text and rejects a mime that does not match the bytes', () => {
    const notes = validateCaptureBytes({
      bytes: textBytes('Rent is due on Friday.'),
      declaredMime: 'text/plain',
      filename: 'notes.txt',
    });
    assert.equal(notes.kind, 'text');

    assert.throws(
      () =>
        validateCaptureBytes({
          bytes: textBytes('%PDF-1.4\n'),
          declaredMime: 'text/plain',
          filename: 'notes.txt',
        }),
      (error: unknown) => error instanceof CaptureError && error.code === 'unsupported-type',
    );
  });

  it('rejects html, empty files, binary text, and oversized files', () => {
    assert.throws(
      () =>
        validateCaptureBytes({
          bytes: textBytes('<html><body>Hi</body></html>'),
          declaredMime: 'text/plain',
          filename: 'page.txt',
        }),
      (error: unknown) => error instanceof CaptureError && error.code === 'unsupported-type',
    );
    assert.throws(
      () => validateCaptureBytes({ bytes: new Uint8Array(), declaredMime: 'text/plain', filename: 'empty.txt' }),
      (error: unknown) => error instanceof CaptureError && error.code === 'unreadable',
    );
    assert.throws(
      () =>
        validateCaptureBytes({
          bytes: Uint8Array.of(0x68, 0x00, 0x69),
          declaredMime: 'text/plain',
          filename: 'notes.txt',
        }),
      (error: unknown) => error instanceof CaptureError && error.code === 'unreadable',
    );
    const oversized = new Uint8Array(CAPTURE_LIMITS.maxFileBytes + 1);
    oversized.set(textBytes('%PDF'));
    assert.throws(
      () => validateCaptureBytes({ bytes: oversized, declaredMime: 'application/pdf', filename: 'big.pdf' }),
      (error: unknown) => error instanceof CaptureError && error.code === 'too-large',
    );
  });
});

describe('pdf text', () => {
  it('reads literal, hex, and array text, including escapes', () => {
    assert.equal(extractPdfOperators('BT (Hello \\(there\\)) Tj ET'), 'Hello (there)');
    assert.equal(extractPdfOperators('<4869> Tj'), 'Hi');
    assert.equal(extractPdfOperators('[(Hello) -20 ( there)] TJ'), 'Hello there');
    assert.equal(extractPdfOperators('<FEFF00480069> Tj'), 'Hi');
  });

  it('inflates a text stream and ignores an /Encrypt mention inside that stream', () => {
    const pdf = pdfStream('/Filter /FlateDecode', zlibSync(textBytes('BT (See /Encrypt later) Tj ET')));
    const extracted = extractPdf(pdf);
    assert.equal(extracted.text, 'See /Encrypt later');
    assert.equal(extracted.images.length, 0);
  });

  it('stops on a password-protected trailer and on too many pages', () => {
    assert.throws(
      () => extractPdf(textBytes('%PDF-1.4\ntrailer\n<< /Encrypt 2 0 R >>\n%%EOF')),
      (error: unknown) => error instanceof CaptureError && error.code === 'password-protected',
    );
    let pages = '%PDF-1.4\n';
    for (let index = 0; index < CAPTURE_LIMITS.maxPages + 1; index += 1) {
      pages += `${index + 1} 0 obj\n<< /Type /Page >>\nendobj\n`;
    }
    pages += 'trailer\n<< >>\n%%EOF';
    assert.throws(
      () => extractPdf(textBytes(pages)),
      (error: unknown) => error instanceof CaptureError && error.code === 'too-large',
    );
  });

  it('keeps a JPEG stream from a scanned page', () => {
    const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9);
    const extracted = extractPdf(
      pdfStream('/Type /XObject /Subtype /Image /Filter /DCTDecode /Width 1 /Height 1 /Rotate 90', jpeg),
    );
    assert.equal(extracted.text, '');
    assert.equal(extracted.images.length, 1);
    assert.equal(extracted.images[0]?.rotation, 90);
    assert.equal(extracted.images[0]?.bytes[0], 0xff);
  });
});

describe('capture draft', () => {
  it('uses the text layer of a PDF without OCR', async () => {
    let recognized = 0;
    const pdf = pdfStream('', textBytes('BT (Rent is due Friday.) Tj ET'));
    const draft = await buildCaptureDraft(
      { source: 'document', filename: 'rent.pdf', mime: 'application/pdf', bytes: pdf, localUri: 'file:///rent.pdf' },
      {
        ...deps,
        recognize: async () => {
          recognized += 1;
          return { text: 'should not run', ran: true };
        },
      },
    );
    assert.equal(recognized, 0);
    assert.equal(draft.text, 'Rent is due Friday.');
    assert.deepEqual(draft.warnings, []);
  });

  it('recognizes a scanned PDF and reports a short or missing result', async () => {
    const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9);
    const pdf = pdfStream('/Type /XObject /Subtype /Image /Filter /DCTDecode /Width 1 /Height 1', jpeg);
    const input = {
      source: 'document' as const,
      filename: 'scan.pdf',
      mime: 'application/pdf',
      bytes: pdf,
      localUri: 'file:///scan.pdf',
    };
    const unavailable = await buildCaptureDraft(input, {
      ...deps,
      recognize: async () => ({ text: '', ran: false }),
    });
    assert.deepEqual(unavailable.warnings, ['ocr-unavailable']);

    const blurry = await buildCaptureDraft(input, {
      ...deps,
      recognize: async () => ({ text: 'Hi', ran: true }),
    });
    assert.deepEqual(blurry.warnings, ['short-text']);
    assert.equal(progressLabel({ stage: 'recognizing', page: 1, pages: 1 }), 'Reading the picture…');
  });

  it('refuses blank paste and external AI without consent', async () => {
    await assert.rejects(
      () => buildCaptureDraft({ source: 'paste', text: '   ' }, deps),
      (error: unknown) => error instanceof CaptureError && error.code === 'unreadable',
    );
    assert.throws(
      () => assertExternalAiConsent(false),
      (error: unknown) => error instanceof CaptureError && error.code === 'consent-required',
    );
    assert.equal(warningsForRecognition('', true)[0], 'unrecognized');
  });
});

describe('android share intake', () => {
  it('keeps shared text and refuses links, video, and multiple files', () => {
    assert.equal(interpretAndroidShares([{ shareType: 'text', value: 'Hello' }]).type, 'text');
    const link = interpretAndroidShares([{ shareType: 'url', value: 'https://example.com/secret' }]);
    assert.equal(link.type, 'rejected');
    const remoteFile = interpretAndroidShares([{ shareType: 'file', value: 'https://example.com/file.pdf' }]);
    assert.equal(remoteFile.type, 'rejected');
    assert.equal(interpretAndroidShares([{ shareType: 'video', value: 'file:///clip.mp4' }]).type, 'rejected');
    assert.equal(
      interpretAndroidShares([
        { shareType: 'image', value: 'file:///a.jpg' },
        { shareType: 'image', value: 'file:///b.jpg' },
      ]).type,
      'rejected',
    );
    const local = interpretAndroidShares([{ shareType: 'file', value: 'content://docs/lease.pdf', mimeType: 'application/pdf' }]);
    assert.equal(local.type, 'file');
    if (local.type === 'file') {
      assert.equal(local.uri, 'content://docs/lease.pdf');
    }
  });

  it('routes only the share host to capture', () => {
    assert.equal(redirectSharedPath('/library'), '/library');
    assert.equal(redirectSharedPath('clearit://expo-sharing/incoming'), '/capture?intake=share');
  });
});
